---
title: "Services with no usage API, collected through the browser session: syncing quietly every 5 minutes"
description: "Two services with no usage API, collected through the browser session by a Chrome extension, sent only when the cookie hash changes, and kept in Redis only."
translatedFrom: 2026-05-14
source: obsidian
---

Two of the five services had no usage API. Cursor and ChatGPT. Go into the console and the numbers are there, but the official API won't give them to you. Precisely, the two services the team uses most were the two without an API. Leave them out and the dashboard loses its purpose.

> **Summary**
> Problem: both services show usage only as a console screen and expose nothing through an API.
> Decision: a Chrome extension hands the browser session to the server, and the server calls the internal endpoints on the user's behalf.
> Result: the session refreshes every 5 minutes and is sent only when the cookie hash changes. The session is stored only in Redis and is never returned in any response.

## Moving the session over

Being logged in to the service in a browser means that browser holds a valid session cookie. An extension can read that cookie and send it to a server. The server uses the cookie it received to call the internal endpoints the dashboard needs.

A person could also copy and paste the session every day, but within a few days they forget to refresh. Forget, and the screen shows zero, which is exactly the failure I wanted to avoid in the previous post. So I made it a goal to take hands off the process.

```mermaid
flowchart TD
  A[chrome.alarms every 5 min] --> B[Read cookies for the target sites]
  B --> C[Compute hash of the cookie string]
  C --> D{Same as the stored hash?}
  D -->|same| E[Skip the upload]
  D -->|different| F[POST /api/session-sync]
  F --> G[Check x-sync-secret]
  G --> H[Zod validation]
  H --> I[Redis session:service:account]
  F --> J[On failure, record in chrome.storage]
```

## What quiet syncing requires

What I cared about most in automatic syncing is **making it look like nothing happens**. Uploading the same cookie every 5 minutes only grows the server log and the traffic.

```typescript
function simpleHash(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;   // Keep it a 32-bit integer
  }
  return String(hash);
}

const nextHash = simpleHash(cookieHeader);
if (!force && state.lastCookieHash === nextHash) {
  console.log('[Sync] No change, skipping upload');   // The request is never built
  return;
}
```

The hash is not a cryptographic one. All I need is to know whether it changed, so a short integer hash is enough. What matters is that I did not use this value for authentication. A different cookie with the same hash must never end up stored on the server.

Sending is gathered in one place. Instead of copying code per service, the same function takes a different service name.

```typescript
const response = await fetch(syncUrl, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-sync-secret': syncSecret },
  body: JSON.stringify({
    service: 'cursor',
    cookies: cookieHeader,
    userAgent: navigator.userAgent,
    updatedAt: new Date().toISOString(),
  }),
});
```

Failure is not passed over silently. A failed upload records the last attempt, the last success, and the error in `chrome.storage.local`. Opening the popup shows it right away. With no indication on screen, the user cannot tell whether syncing is working.

The default interval is 5 minutes, and the popup can trigger a sync now, for everything or per service. The `force` argument is that path, so the cookie is sent even if the hash matches when the user asks for it explicitly.

The extension is built with Plasmo. Three parts: a background alarm, a content script that reads the login state, and a popup that shows the status.

For ChatGPT cookies alone were not enough. The request needs a bearer token, so the content script obtained the token from the page's session information. It checks every 30 seconds and the background also tries to obtain a fallback through the session API. The token goes up in the same request as the cookies.

## The boundary on the server side

A session is as sensitive as a password. I decided first where this value lives and who can see it.

| Item | Decision |
| --- | --- |
| Where it is stored | Upstash Redis only. Never in server memory, logs, or response bodies |
| Authentication | Compare a secret header (`x-sync-secret`) shared between the extension and the server |
| Input validation | Zod checks service, cookies, bearer, userAgent, and time |
| CORS | Allow only POST and OPTIONS |
| Exposure | Sessions are used only for lookups and are never returned to the screen or in an API response |

Validation sits on the line after authentication, not the first line of the route. A request with the wrong secret does not even have its body read.

```typescript
export async function POST(request: Request) {
  const secret = request.headers.get('x-sync-secret');
  if (secret !== process.env.SYNC_SECRET) {
    return jsonError(401, 'INVALID_SECRET', 'Invalid sync secret.');
  }

  const parsed = sessionSyncBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return jsonError(400, 'INVALID_BODY', 'Missing or invalid session fields.');
  }

  await setSyncedSession(parsed.data);
  return withCors(NextResponse.json({ ok: true, service: parsed.data.service }));
}
```

The server module draws its boundary with `server-only`. If a client component imports the Redis client directly, the build stops. Because of that boundary, sending the session down to the browser for convenience was not an option.

The extension's host permissions are limited to the two domains it needs. Granting broadly from the start is hard to narrow later.

## The accounts mixing up

The company uses Cursor with several accounts. At first I merged them into one service with no account separation, and the account count and the cost on screen did not match.

Two causes overlapped. The shared admin account's session was synced too, and the session key was one per service, so the last session synced overwrote the ones before it.

The fix was to put the account in the key. The account ID is already inside the cookie, so decoding the cookie value and reading the first part was enough.

```typescript
function extractAccountId(cookies: string): string | null {
  const raw = cookies.match(/<session cookie>=([^; ]+)/)?.[1];
  if (!raw) return null;
  const decoded = decodeURIComponent(raw);     // Decode the encoded separator (::) first
  return decoded.split('::')[0] || null;      // The first part is the account ID
}

const sessionKey = (service: string, accountId?: string) =>
  accountId ? `session:${service}:${accountId}` : `session:${service}`;
```

Keys in the old format were absorbed through migration. On lookup I read the multi-account keys first, and only add a legacy key remaining to the list when its account ID is not already present. Changing the key structure in production leaves old keys alive like ghosts, so I chose to merge on the read side instead of deleting them.

I found this bug by looking at the numbers on screen, not the code. A person noticed that the account count and the cost did not match first, and it is the kind of problem a test would have caught faster.

## The risk of this approach

Using internal endpoints instead of an official API means the behavior can change without notice.

- If the response structure changes, collection stops. Instead, a Zod validation failure shows as `SCHEMA_CHANGED` on screen.
- If the session expires, you have to sign in again. Until then, `SESSION_EXPIRED` shows.
- If an endpoint name or parameter changes, the adapter has to be fixed.

I could not remove the risk. Instead I made it visible on screen the moment it becomes real. I judged loud failure better than quietly becoming zero.

There is one more problem left. The sync secret that goes into the extension bundle carries a `PLASMO_PUBLIC_` prefix, so it is inlined into the build output as is. Anyone who installs the extension can pull the value out. While this is used personally, I accepted that; to distribute it to the team, the secret has to move behind a proxy API. I'll write about that again in part 4.

The next post is the most debated number among what we collected: "the cost of an unlimited plan".
