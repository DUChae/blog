---
title: "Keeping the async queue as it is, and adding one API that waits and answers"
description: "Next to an async capture API where you register and then poll for status, I needed a synchronous API that returns an image URL in one call. This covers how I put it on top of the existing q…"
translatedFrom: 2026-12-01
source: obsidian
---

The capture service's API was originally asynchronous. The existing admin registers a skin ID and gets a job number, asks for the status every 2 to 3 seconds, and downloads the image when it's done. But the request note from another internal system had a different shape. Send a key and an ID (or a URL), and get a single image URL back as the answer.

> **Summary**
> Background: I needed a synchronous API that returns `{url}` in one call, but capturing could only run in Chrome inside a separate worker container.
> Decision: The API puts a job in the existing queue and waits up to 90 seconds, checking its status. Each request gets a job key made of `req:` and a random value, which separates it from skin thumbnails without a schema change.
> Result: Running it end to end with real Chrome, a request by ID against a local fixed page got the URL back in about 3.6 seconds, and the deployment image check script tests this flow on every commit.

## The requirement was simple

The request format looked like this (values are made up).

```json
{ "key": "…", "mtype": 1, "url": "site-123" }
{ "key": "…", "mtype": 2, "url": "https://example.com" }
```

`mtype` 1 is an ID. The service builds the URL by putting the ID into a configured URL pattern. To attach it to another server, only the base URL in the config needs to change. `mtype` 2 is an external URL as is. We decided to accept any site, and the existing destination check blocks internal network and metadata addresses.

## Weighing the options

Capturing couldn't happen in the API process. Chrome runs only inside the worker container, where outbound traffic to the internal network is blocked. So having the API capture directly was out from the start.

| Option | Judgment |
| --- | --- |
| Run Chrome directly in the API container | Dropped, because it breaks the outbound block and the privilege separation |
| New table and a dedicated worker | Means building the queue logic (claiming, retries, recovery) a second time |
| Put it in the existing queue and have the API wait | The only new parts are a wait loop and file cleanup |

I went with the third. The problem was that the existing queue was built around "skins." Pending requests for the same skin are merged into one, and when a new result arrives, the previous file is deleted. If synchronous requests mixed into those rules, they could get merged with someone else's request or have their file deleted.

## Prefixing the key so they never mix

Each request gets a job key made of `req:` and 32 random characters. A skin ID can't contain `:`, so the two kinds never overlap. Since the key is different every time, requests are never merged and never delete each other's files. The table stays the same, so there's no migration either.

After registering, the API checks the status every 0.5 seconds and returns the URL when it's done. Below is a simplified version of the actual code.

```typescript
const { id } = await queue.enqueue(`req:${randomHex(16)}`, url);
const deadline = Date.now() + 90_000;
while (Date.now() < deadline) {
    await sleep(500);
    const job = await queue.find(id);
    if (job?.status === 'failed') return error(502, 'capture_failed', job.failureReason);
    if (job?.status === 'done') return ok({ url: `${publicUrl}/files/${job.resultFile}` });
}
return error(504, 'timeout', '잠시 후 다시 요청하세요.');
```

The result file name is the job number plus a 128-bit random value. The `/files/` path opens without authentication, but you have to know the name to open it. The path only serves a file after checking in the DB that it's the current file of a `req:` job, so skin thumbnails never go out this way.

Files are kept for 2 hours after completion. The request was to let the receiving side download again if it failed partway. Each time the worker picks up work, it deletes files older than 2 hours. Where to store the downloaded image is up to the caller.

## The idea of changing the key on every request

During the design, a suggestion came up: "Wouldn't it be safer to hand out a new key with every response?" The next request would then use the new key it received.

This approach gets stuck after a single missed response. If the connection drops during the 90-second wait, the server has already changed the key but the caller doesn't know the new one. If two people call at almost the same time, both bring the same key, and whoever gets in first changes it, so the other fails. The first key has to be shared in advance anyway, and the traffic is HTTPS, so the security gain was small too.

So we decided to fix one 64-character random key and change it only when a leak is suspected. What changes every time is the result file URL.

## What I gained and what I gave up

What I gained is a small change. The code added two API paths (the request and the files), two queue methods, and a few lines of worker cleanup, with no schema change. The tests cover the normal flow, failure, timeout, 9 kinds of invalid input, file path access, and the 2-hour cleanup. I also confirmed that deliberately removing the prefix check or the retention condition makes tests fail.

I ran it end to end for real too. Locally I started the fixed-page server, the API, the worker, and Chrome, and called it. The ID request got a URL back in about 3.6 seconds. With both request types, I downloaded a 1000px wide WebP from that URL. I added the same flow to the deployment image check script. I also confirmed that this script fails when the public URL value is removed from the config.

What I gave up is clear too. When the worker fails, it retries after 30 and then 120 seconds, but the API only waits 90 seconds. In effect, it only returns the first attempt's result. With a single worker, if requests pile up, later requests can wait on earlier captures and get a 504. Since a response can take up to 90 seconds, the timeout on the proxy in front has to be longer than that. And with one key, a leak in one place means every caller has to change it together.

The production server hasn't been decided yet. Once it is, running the same check script on that server is the next step.
