---
title: "Accepting logins through links signed by an external system"
description: "This tool had to be limited to users of our internal groupware, and it had to record who did what. Instead of building a new login screen, I let people in only through links signed by the groupware. This post covers verifying those links and creating a session."
translatedFrom: 2026-11-28T11:03:22.169Z
---

This tool had to be limited to users of our internal groupware, and it had to record who did what. Instead of building a new login screen, I let people in only through links signed by the groupware. This post covers verifying those links and creating a session.

## Choosing the approach

Attaching only the user ID to the URL isn't safe. Change the ID in the URL to someone else's and you get in as that person, and the activity records become untrustworthy.

The plan document listed three options: standard SSO (OIDC or SAML), signed links, and passing only the ID. It notes that SSO is the safest, but the groupware is built in-house, so we could define the link format ourselves, and I went with signed links.

## The link and its signature

The link carries the ID, name, account type, issue time, and signature. The signature is an HMAC made with a shared secret key. The real key and URL aren't shown.

```
/auth/groupware?uid=..&name=..&type=..&ts=..&sig=..
sig = HMAC-SHA256(shared secret key, `${uid}\n${name}\n${type}\n${ts}`)
```

Verification happens in order. First it checks that the three fields are 100 characters or fewer with no control characters, and that the timestamp and signature are well formed.

Then it compares the signature in constant time, and finally checks that the issue time is within 120 seconds either way. If the secret key is shorter than 32 characters, it's blocked as a configuration error.

The `next` parameter appended to the link isn't signed. Instead, it only accepts in-site paths that start with `/` and don't start with `//` or `/\`; any other value is replaced with `/`.

The link has to be generated at the moment the user clicks the menu. If it's generated ahead of time and embedded in the page, it expires after 2 minutes. I wrote this rule in a comment in the reference script that generates the links.

## The app issues its own session

If the signature checks out, the app issues a new session cookie. The cookie holds the user info and an expiry time, and is signed with a different key from the link secret.

It's valid for 12 hours. The cookie is `HttpOnly` and `SameSite=Lax`, with `Secure` turned on in production.

Once issued, the app sends a 303 redirect to a URL without the signature values and adds `Referrer-Policy: no-referrer` to the response.

`proxy.ts` sees every request first. Without a valid session cookie, APIs get a 401 JSON response and pages get a notice screen. Static files and paths under `/auth` are excluded from the check.

```ts
export function proxy(req: NextRequest) {
  if (readSessionToken(req.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.next();
  }
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ success: false }, { status: 401 });
  }
  return NextResponse.rewrite(new URL("/auth/denied?reason=signin", req.url));
}
```

The user recorded in the activity log comes from this cookie, not from the request body. That way the app doesn't trust values sent by the browser.

## Name encoding broke the signature

After the links went live, only some accounts were blocked with "Unable to verify the link." The cause is written in the commit message and code comments.

The groupware (PHP) signs session values as raw bytes and percent-encodes them. When a name was in EUC-KR, `URLSearchParams` decoded it as UTF-8 and mangled the characters, which changed the signed message.

The fix was to decode the query directly as bytes instead of as strings. The signed message is also built by concatenating the raw bytes.

```ts
const message = Buffer.concat([
  bytes("uid"), newline, bytes("name"), newline,
  bytes("type"), newline, Buffer.from(ts),
]);
```

Only the strings shown on screen are interpreted separately. It tries reading them as UTF-8 and falls back to EUC-KR if that fails.

```ts
function decodeText(bytes: Buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}
```

In the same commit, I made it log each failure cause separately. A malformed field, a malformed timestamp or signature, and a signature mismatch each produce a different log.

The signature mismatch log also records whether the name reads as UTF-8. A code comment notes that if everyone is blocked with this log, the secret keys on the two sides differ.

## The cost of dropping the standard

The gain is a way to identify and record users without passwords or a login screen. On the app side, the code is one verification file, one redirect route, and one `proxy.ts`.

What I gave up is the standard. Both sides have to keep the link format and secret key identical, and if only one side changes, everyone gets blocked. A link is only usable right after the click, and after 12 hours users have to come back in through the groupware.

Permissions aren't split either. The account type in the link is included in the signature and the session, but it isn't used for authorization; anyone who logs in can use every screen. There are no automated tests, including none that reproduce the encoding problem above.

---

*This post was originally published on Velog on 2026-11-05. Original (Korean): [외부 시스템이 서명한 링크로 로그인 받기](https://velog.io/@du-log/signed-link-login)*
