---
title: "The login signature hidden from access logs was still in the error log: internal SSO with signed links"
description: "I added a way to log in to an admin screen that used a shared password, through links signed by an internal portal. How each link works only once, why the cookie went from Strict to Lax, an…"
translatedFrom: 2026-12-21
source: obsidian
---

The login signature travels in the URL, so I checked the proxy logs first. The access log already had a filter that hides the signature. But when I ran the same proxy version locally with no server behind it and sent a request, the error log that recorded the 502 had the signature printed as is.

> **Summary**
> Problem: The admin screen opened with a single shared password, so there was no way to verify who edited an answer.
> Fix: It now accepts login links signed with HMAC by the internal portal, and stores used signatures in the DB so they can't be used again. The signature is hidden in the error log too.
> Result: In production, a valid link logs in, reusing it returns 403, and 0 signatures were left in the logs. I haven't yet confirmed an actual employee logging in through the menu.

## With a shared password, I couldn't tell who made an edit

In this chatbot's admin screen, editing an answer document shows it to visitors right away. The change history did keep a name, but it was a field the editor typed in. With one password for everyone, nobody would know if someone typed another person's name.

The company has an internal portal that employees are already logged in to. If a portal menu leads straight into the chatbot admin, there is no password to share, and the name becomes a verified value.

## Options and choices

| Decision | Options | Choice |
|---|---|---|
| Verifying the person | Keep the shared password / link signed by the portal | Signed link. The password stays for emergencies |
| Remembering used signatures | Memory / DB | DB, so reuse is blocked even after a restart |
| Editor name | Value sent by the screen / value in the session | The session value when logged in through SSO |

The link carries the user id, name, job level, creation time, and a signature. The signature is an HMAC-SHA256 over the first four values, made with a secret key only the two servers know. Changing any value breaks the signature.

```mermaid
sequenceDiagram
  participant U as Employee browser
  participant P as Internal portal
  participant C as Chatbot server
  U->>P: Click the menu (already logged in to the portal)
  P-->>U: Redirect to a signed link
  U->>C: Id, name, job level, time, signature
  C->>C: Check signature and time, check if already used
  C-->>U: Session cookie, redirect to the admin screen
```

## Decisions and reasons

### A link works once, within 120 seconds

URLs easily end up in browser history and logs. So the server rejects links whose time differs from its own by more than 120 seconds, and rejects a signature that was already used.

Checking and storing a used signature is a single SQL statement. Splitting it into "look it up, then insert if missing" could leave a gap for the same link to slip in. Below is a generalized example with the same structure.

```js
// Example: the signature column is the primary key, so the same value can't go in twice
const { changes } = db
  .prepare("INSERT OR IGNORE INTO used_links (signature, expires_at) VALUES (?, ?)")
  .run(signature.toLowerCase(), issuedAt + 120);
if (!changes) return reject("link already used");
```

`toLowerCase()` has a reason too. A hex signature decodes to the same value in uppercase. Stored as is, the same signature with different letter case would look new. I added a test that a used link is still rejected after its signature is changed to uppercase.

### Line breaks inside values are blocked too

The four values are joined with line breaks before signing. If a value could contain a line break, the same string could be split into a different id and name. So if the id or name contains control characters such as line breaks, the link is rejected even when the signature matches.

On rejection, the screen always shows the same message. Whether the signature was wrong, the time had passed, or the link was already used goes only to the server log. That log doesn't include the URL or the signature either.

### The session cookie went from Strict to Lax

The session cookie used to be `SameSite=Strict`. Strict cookies aren't sent on navigation that starts from another site. Going from the portal to the admin screen is exactly that case, so I changed it to `Lax`. Below is an example trimmed to the attribute that changed.

```diff
- Set-Cookie: session=...; HttpOnly; Secure; SameSite=Strict
+ Set-Cookie: session=...; HttpOnly; Secure; SameSite=Lax
```

Even with Lax, requests that edit or delete answers are blocked separately. They need a dedicated header, and when another site tries to attach it, the browser asks the server for permission first and the server doesn't grant it. A browser test also confirmed the flow of arriving from another site and being logged in.

### The same filter on the error log

Back to the problem from the start. In the Caddy proxy, the access log for handled requests and the error log for things like 502 go out through different loggers. The filter on the access log didn't apply to the error log.

A signature left in the error log can be riskier than one in the access log. A 502 means the request never reached the chatbot server. That signature hasn't been used yet, so someone reading the log could have used it while it was still valid.

So I added the same filter to the default logger. Below is a generalized example with the same structure.

```diff
  {
    # the access log already has the same filter
+   log default {
+     format filter {
+       request>uri query {
+         replace signature REDACTED
+       }
+     }
+   }
  }
```

Locally, the signature was in the error log before the filter and 0 were left after it. I put this filter into production first and only then turned SSO on.

## What I gained and what I gave up

Edits by people who came in through SSO are now recorded as `name(id)`. Even if the screen sends a different name, the server overwrites it with the one in the session.

These are the results in production, checked with links signed for testing.

| Request | Result |
|---|---|
| Valid signature | 302, redirected to the admin screen |
| Same link again | 403 |
| Wrong signature | 403 |
| Signatures left in app and proxy logs | 0 |

There are things I gave up. Password login stays for emergencies, so the name of someone who comes in that way is still whatever they typed. Editor names go into the daily commit that saves answer documents to the repository, and now the user id is recorded there too.

At first only two job levels were accepted. The same day, it was decided to open it to all employees, so I removed the job level check and use the level only when computing the signature. Everyone who gets in has the same permissions, so splitting what each person can do would need separate work.
