---
title: "When fetching a user-supplied URL, does the timeout cover the body too?"
description: "Before handing a URL to an external screenshot service, the web page capture feature fetches it once on the server to check whether it's a shell page containing just one iframe. That request had no time limit and no size limit, so a server that never responded or kept sending forever could stall the capture request. This post covers putting limits on that request."
translatedFrom: 2026-11-27T23:22:50.896Z
---

Before the web page capture feature hands a URL to an external screenshot service, the server fetches that URL once. The point is to check whether it's a shell page containing just a single iframe.

That request had no time limit and no size limit. If it hit a server that never responded or kept sending forever, the capture request could get stuck there. This post covers putting limits on that request.

## The request that detects shell pages

The original code was this simple. I've trimmed the real code here.

```ts
const probe = await fetch(url, { cache: "no-store", redirect: "manual" });
const html = await probe.text();
if (html.length < 10000 && html.includes("<iframe")) {
  // switch to the iframe URL and capture that
}
```

Only small pages under 10,000 characters count as shells. Anything larger isn't a shell, so there's no reason to read the body to the end. Where to put a limit was clear.

## Testing whether the timeout covers the body

For a time limit, you pass `AbortSignal.timeout(5000)` to `fetch`. I tested separately whether that limit only covers receiving the headers or also covers reading the body.

I ran three servers locally: one that never responds, one that trickles the body one byte every 0.5 seconds, and one that sends a body forever.

The non-responding server hit `TimeoutError` at 5.0 seconds. Two runs gave 5034ms and 5001ms.

The trickling server was also cut off at 5.0 seconds, at 5004ms and 5001ms. The headers had already arrived, so this means the timeout also applies while reading the body.

For the server that sends forever, the size limit kicked in before the timeout. That one was cut off at 387ms and 183ms.

## A byte limit or a character limit

I built the size limit by reading the stream chunk by chunk and stopping once the accumulated bytes exceed the cap. But the shell check is based on character count.

The two aren't the same. Korean characters take 3 bytes each in UTF-8.

With a byte limit of 10,000, a Korean page gets cut off past just 3,300 characters. A page that is a shell could be missed because it can't be read.

So I set the byte limit to 30,000, three times the character limit, and left the character-count check as it was. The limit is a way to stop reading early; whether a page is a shell is still decided by character count.

```ts
const PROBE_MAX_CHARS = 10000;
const PROBE_MAX_BYTES = PROBE_MAX_CHARS * 3;

async function readProbeHtml(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > PROBE_MAX_BYTES) return null;
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(chunks).toString("utf8");
}
```

When the limit is exceeded it returns `null`, and the caller treats the page as not a shell and captures the original URL. A test with a 27KB page of 9,000 Korean characters read correctly.

The actual number of characters read was 9,037. After cutting off the endless body, the server-side connection closed too.

## Cleaning up the rate-limit tables in the same file

The same route had two `Map`s counting requests per address. There was no code removing an address's entry once it had appeared, so they kept growing as long as the server was up.

I made it remove expired entries once a minute. The limiting behavior itself didn't change.

One test failed along the way. After recording 500 addresses and moving the clock forward a day, the daily table didn't shrink.

The cause was my test. I had only replaced `Date.now`, but the code gets today's date with `new Date()`, so the clock never moved. Replacing `Date` as a whole made it pass.

61 seconds later, a single call shrank the per-minute table to 1 entry, while the daily table stayed the same within the same day. On the next day, all of yesterday's entries were removed.

## What I gained and what I gave up

The gain is that this request never hangs for more than 5 seconds and never reads more than 30,000 bytes.

What I gave up is shell detection for slow sites. A site that can't respond within 5 seconds skips detection and is captured at its original URL.

If that site really was a shell page, the shell gets captured instead of the inner page. 5 seconds is a chosen value, not one picked by measurement.

The testing has limits too. This route blocks requests to local addresses, so I couldn't call the whole route against a local server. Instead, I cut the relevant code out of the route file as is and tested it against local servers.

There were 11 tests and all passed. For the whole route, I only called it with one public URL to confirm it goes through this request. I passed a fake key to the external screenshot service and confirmed it was rejected, and the logs showed no probe failure warnings.

All the measurements are over local loopback, so they include no network latency.

---

*This post was originally published on Velog on 2026-11-06. Original (Korean): [사용자가 준 주소를 가져올 때, 시간 제한은 본문까지 덮을까](https://velog.io/@du-log/fetch-timeout-and-size-limit)*
