---
title: "To send a preview link to someone else, I had six things to decide"
description: "I designed a share link that shows a page being edited without a login. This post covers when to freeze the content, how long the link lives, how many links one person can make, whether lin…"
translatedFrom: 2026-12-19
source: obsidian
---

The editor's full preview could only be seen by a logged-in admin. "Preview link sharing" was one of the candidates I picked while comparing other web builders, and this time I added a "링크 복사" (copy link) button to the preview screen. It is one button, but it creates an address that opens without a login, so there was a lot to decide.

> **Summary**
> Problem: Once an address that opens without a login goes out, you do not know who will see it. So content, lifetime, count, and revocation had to be decided up front.
> Decision: Freeze the content at the moment the link is made, open it for 1 or 7 days only, limit how many links can be made per day, and leave out revocation this time with a notice instead.
> Result: There is no real server yet, so it was built on a fake server. 2 new browser tests and 23 related tests passed.

## A preview address already existed

The normal preview had already changed before share links. A strict CSP on the admin screen blocked menu and slider scripts inside the preview, so the preview moved to the site address (a different origin). The editor sends the current document to the server, and the server returns an address that lives for a few minutes.

A share link is a small change to that address. The differences are that the viewer is someone who is not logged in, and that it lives for days, not minutes. Those two differences added more things to decide.

## The content is frozen when the link is made

The first question was what the viewer sees. It could be the saved version, or it could keep following the content being edited.

The choice was "the content at the moment the link is made." Unsaved content is included, and edits made after that are not shown. The test checks this directly. After making the link, it adds a section and saves, and the share address must still show the same number of sections.

## Decisions and their costs

| Decision | Choice | Cost |
| --- | --- | --- |
| Content | Frozen when made | To show later edits, you have to make a new link |
| Lifetime | 1 day (default) or 7 days | It lives longer than the normal preview (minutes), so the server needs storage and a cleanup job |
| Count | Daily limit per admin (20 on the fake server), 429 beyond it | Someone who makes a lot of links in a day gets blocked |
| Revocation | None this time | A link sent by mistake stays open until it expires |
| Address | Unguessable token (24 bytes on the fake server) | Anyone who knows the address can open it |
| Contact form | Sending is blocked | You cannot check in the preview whether the form works |

The daily limit is there because share links live longer than normal previews. Normal previews are not counted.

Revocation was left out of this round. Instead, the panel that makes the link says so plainly: "링크를 받은 사람은 로그인 없이 지금 내용을 봅니다. 링크를 만든 뒤에 고친 내용은 보이지 않고, 고른 기간이 끝나면 열리지 않습니다. 중간에 거둘 수는 없습니다." (The recipient sees the current content without logging in. Edits made after the link is created are not shown, it stops opening when the chosen period ends, and it cannot be revoked in the meantime.)

## What is blocked because strangers open it

The share address response carries four headers. The fake server code is simplified.

```ts
const headers = {
  "x-robots-tag": "noindex, nofollow", // keep it out of search
  "cache-control": "no-store",          // keep it out of caches along the way
  "referrer-policy": "no-referrer",     // do not leak the address when a link is clicked
};
// form-action 'none' is added to the public page CSP to block form submission
```

It neither reads nor sets cookies. The test opens the address in a new browser context with no cookies and checks that the four headers are there and that the response has no `Set-Cookie`.

The contact form is blocked in two layers. One is CSP `form-action 'none'`. The other is a script that catches `submit` on the whole window first, for forms whose script sends with `fetch`. A notice bar at the top of the page says when it closes and why things are blocked.

```js
addEventListener("submit", event => {
  event.preventDefault();
  event.stopImmediatePropagation();
  say("미리보기에서는 문의가 보내지지 않습니다.");
}, true);
```

## No host support means no button

The editor does not call the server directly; it only calls functions the host gives it. Sharing got its own function instead of widening the existing `preview` function.

```diff
  preview?: (input) => Promise<{ url: string; expiresAt?: string }>;
+ sharePreview?: (input & { days: 1 | 7 }) => Promise<{ url: string; expiresAt: string }>;
```

The worker's report gives two reasons. Whether to show the button can be decided just by whether this function exists, and a server that does not support sharing yet keeps working as is. Sharing must tell people when the link closes, so `expiresAt` is required. The server request adds `share: true` and `days` to the same `POST preview`, because rendering and validation are the same.

## Expiry was checked with the server clock

The server decides expiry, so the browser's fake clock could not test it. The fake server alone has a test-only address that moves its clock forward. The test moves it past 7 days and 1 minute, opens the link again, and checks for a 404 and the notice "기간이 끝나 열리지 않습니다" (it has expired and will not open).

| Test | Result |
| --- | --- |
| New browser tests (share flow, board default value) | 2 passed, both failed on the code before the change |
| Related browser tests | 23 passed |
| Server contract tests (fake server) | 34 passed |

## What is not checked yet

All of this is against the fake server. It has not been connected to a real server or site address yet. The token length, frozen storage, headers, daily limit, and cleanup after expiry were handed to the server side as a list.

The screen message when the daily limit is hit was not checked with a browser test; only the server state was checked in a unit test. The link panel on a phone width was not checked either.
