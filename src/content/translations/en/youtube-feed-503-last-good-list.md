---
title: "Half of the YouTube Feed Requests Returned 503, and Retries Were Not Enough"
description: "I built a block that shows a channel's latest videos with no upkeep, and the public feed returned 503 for 4 of 8 requests. Here is why retries alone fell short, and how I split the fallback…"
translatedFrom: 2026-12-24
source: obsidian
---

I built a main page block that shows the latest videos from a YouTube channel. When I ran a full check on the finished work, our video list API returned 503 four times in a row.

> Problem: YouTube's public feed often returned 503, and one failure made our own API return 503 for 30 seconds.
> Fix: On a 5xx we now make up to 4 attempts right away. Longer failures are covered by "keep the last good list," which was there from the start.
> Result: Tests confirmed both succeeding on the fourth attempt and keeping the list while the feed fails.

## A list that has to keep up on its own

The core of the request was "linked to the channel in real time, with no upkeep afterwards." When a new video goes up or a title changes, nobody should have to touch anything.

So I decided to read the channel's public feed on the server, which needs no API key. The channel ID is the only value written in the code. The list stays in server memory for 5 minutes, and the main page never waits for YouTube to respond.

The problem showed up in the check before deployment. Our API, called at 2-second intervals, returned 503 all four times. The response times were 0.02 to 0.05 seconds. That was too fast for a trip to YouTube.

## The feed was failing, and we were resting

To tell whether our code or YouTube was at fault, I called the feed address directly. These are the results from `curl` on my development PC, all on the same day.

| Time | Requests | 503 |
|---|---|---|
| 13:21 | 8 | 4 |
| 13:31 | 22 | 22 |
| 15:37 | 20 | 4 |

The feed itself was failing often. The rate also varied a lot by time. I could not find out why it returns 503.

One of our own rules made it worse. After a failed read, we did not ask again for 30 seconds. It was meant to avoid hammering a server that is down, but while we had no list at all, a single failure turned into 30 seconds of 503. The 503 that came back in 0.02 seconds was the answer from this pause, not from YouTube.

## Splitting the fallbacks by how long a failure lasts

I added retries to get past short failures. This is a simplified version of the change.

```diff
-  await load(store.feed, TTL, RETRY, async () => parseFeed(await fetchText(FEED_URL)));
+  await load(store.feed, TTL, RETRY, readFeed);

+async function readFeed() {
+  for (let attempt = 1; ; attempt += 1) {
+    const res = await fetch(FEED_URL, { cache: 'no-store', signal: AbortSignal.timeout(5_000) });
+    if (res.ok) return parseFeed(await res.text());
+    if (res.status < 500 || attempt === 4) throw new Error(`responded ${res.status}`);
+    await sleep(250);
+  }
+}
```

A 4xx is likely to be the same on the next call, so it gives up at once. Timeouts are not retried either. Four rounds of 5 seconds would mean a 20-second wait.

Retries cannot get past a stretch like 13:31. When 22 requests in a row fail, four attempts and ten attempts give the same result. So long failures are covered by the list we already have. This rule was there from the first version. When a refresh fails, we do not clear the last good list. We only push back the time of the next attempt.

```ts
// Simplified code
read().then(
  (value) => { entry.value = value; entry.expiresAt = Date.now() + ttl; },
  () => { entry.expiresAt = Date.now() + retry; }, // value stays as it is
);
```

This also needed a definition of "good." Even with a 200, if the body is not in feed format or has no usable video at all, we treat it as a failure. That way a strange response does not overwrite a working list. A feed from a channel that really is empty, on the other hand, is accepted as good.

If we have never received a list, we show the uploads playlist player that YouTube provides instead. This player does not go through the feed. The diagram below shows the order that decides what appears on the page.

```mermaid
flowchart TD
  A[Read the feed] --> B{Did it succeed}
  B -- Yes --> C[Show the new list]
  B -- 5xx --> D[Retry after 250ms, up to 4 attempts]
  D --> B
  B -- Keeps failing --> E{Is there a stored list}
  E -- Yes --> F[Keep the last good list]
  E -- No --> G[Uploads playlist player]
```

A page showing the player checks for the list again every minute. Once there is a list, it checks every 10 minutes and whenever the visitor returns to the tab. It does not change the list while a video is playing.

## What I confirmed and what I still do not know

I checked again locally after the fix. The first call returned 503 in 0.007 seconds. That means the read just before it had failed all four attempts and we were in the pause. The next call returned 200 in 1.5 seconds.

The feed, measured right after that, returned 503 22 times in a row, and the page I opened at that point showed the list. But less than 5 minutes had passed since the list was received, so the normal cache explains that result too. I cannot use it as evidence of surviving a long outage.

Tests confirmed that behavior instead. They cover failing three times and succeeding on the fourth, returning the previous list when a refresh fails after the cache has expired, and keeping the list even when an error page arrives with a 200.

After deployment I called the production API seven times and got 200 every time. That only shows the list held in memory, though, so it does not tell us how often the feed fails from the production server.

One limit remains: the list lives only in process memory. Restarting the server loses it, and if the feed is down at that moment, visitors see the playlist player first. Storing it in a file or the DB would solve this, but since there is a page to fall back to, I did not add storage.

Part 13 covered a 503 from an external API wiping existing data. This time, because "could not read it" and "it is empty" were kept apart from the start, adding retries was all it took.
