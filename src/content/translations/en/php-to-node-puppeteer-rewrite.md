---
title: "PHP was 33MB of a 1.7GB image: why I rewrote the capture service in Node.js"
description: "Before deployment, I rewrote a capture service built with PHP and chrome-php in Node.js and Puppeteer. This covers what I chose by after confirming the language wasn't what made it heavy, h…"
translatedFrom: 2026-12-01
source: obsidian
---

I first built the capture service in PHP. The existing admin system that manages skins was PHP, and attaching in the same language seemed natural. But once I packaged it as a Docker image, it was 1.7GB. I went back and asked whether PHP had to stay at all.

> **Summary**
> Background: Moving the service to Docker on a separate server removed the reason to use the same language as the existing system, and PHP was about 33MB of the 1.7GB image.
> Decision: I chose Node.js and Puppeteer based on the browser control tool rather than language weight, and ported the existing 79 tests first to keep the behavior the same.
> Result: The average capture time for 56 skins went from 10.1 to 5.6 seconds and the image became 1.43GB, but memory per capture went up by 60 to 80MB (measured locally and sequentially, summed PSS inside the image).

## The reason for choosing PHP was gone

There was one reason I chose PHP at first. It had to be easy to attach to the existing admin.

The structure changed in the meantime. We decided not to install anything on the existing server, and the capture service would run in Docker on a separate server and talk only over an HTTPS API. The existing system no longer needed to know what language the capture service used.

So I changed the question. Not "does it have to be PHP," but "what tool fits this service best."

## Taking the image apart, the weight wasn't the language

First I looked at what was heavy in the image.

| Part | Size |
| --- | --- |
| Whole image | About 1.7GB |
| Chromium | About 290MB |
| Korean fonts | About 93MB |
| PHP | About 33MB |

What changing the language could cut was around 33MB. Go, which ships as a single executable, was a candidate too, but in a service where Chrome uses most of the resources, that advantage was small.

So the criterion had to be the tool that drives the browser. The chrome-php library I was using is a community library, and I had separate code to clean up Chrome processes and profiles left behind on shutdown.

## Comparing the options

| Option | Judgment |
| --- | --- |
| Keep PHP + chrome-php | It worked, but I had to fill gaps like process cleanup myself |
| Node.js + Playwright | Screenshots only support PNG and JPEG, no WebP, so I dropped it |
| Go + chromedp | The single-executable advantage was small for this service |
| Node.js + Puppeteer | Maintained by the Chrome team, supports WebP capture and direct DevTools protocol calls |

Puppeteer pins a headless Chrome that matches its own version. That reduces the worry of the browser version in the deployment image drifting from the library. I also recorded that, since it was before server deployment, this was when moving would cost the least.

## Deciding what must not change before rewriting

I first wrote down what must not change during the rewrite. The API paths and response format, the DB schema, the thumbnail spec, the failure checks, and the block rule files. Nothing was supposed to change on the existing admin side.

I set the done criteria in numbers too.

- Port the 79 PHP tests with the same names and the same fixed pages, and pass them
- Pass the full compose check with the deployment image
- Save all 56 in the 56-skin regression
- Delete the PHP code only after all of the above

78 tests were ported. The one left out checked whether a PHP image processing extension was installed, so it had nothing to test in Node.

## Differences that showed up while porting

Porting the tests first made it obvious where the two implementations behaved differently.

Service worker requests were one of them. Puppeteer's request interception caught requests from the page, iframes, and web workers, but not requests sent by a service worker. A request that should have been blocked reached the test server. A thumbnail taken once with a fresh profile has no use for a service worker, so I blocked registration itself.

```typescript
await page.evaluateOnNewDocument(() => {
    Object.defineProperty(ServiceWorkerContainer.prototype, 'register', {
        value: () => Promise.reject(new DOMException('not used', 'NotSupportedError')),
    });
});
```

I also found a weakness in a test itself. The full-page test page was 3000px tall, but headless Chrome preloads about 3000px below the viewport without scrolling. So the test passed even with the scrolling code removed. I raised the height to 6000px so that removing scrolling makes it fail.

## What I gained and what I gave up

I compared by capturing 56 skins sequentially in the same local environment.

| Item | PHP | Node.js |
| --- | --- | --- |
| Saved | 56/56 | 56/56 |
| Average capture time | 10.1 s | 5.6 s |
| Maximum capture time | 27.5 s | 21.1 s |
| Image size | 1.7GB | 1.43GB |
| Peak memory per capture | 446 to 518MB | 528 to 583MB |

Memory is the summed PSS inside the image, measured twice each on two skins. Result image heights matched within 2px for 54 skins, and 2 differed by 4 to 5px. Both are pages whose content changes, and I see that as the reason for the difference.

What I gave up is memory. Each capture uses 60 to 80MB more, and most of that belongs to the Node runtime. Node with Puppeteer loaded was about 81MB, and the PHP CLI about 24MB. I haven't decided yet whether to accept this increase.

PHP didn't disappear from the development environment completely either. The fixed-page server for tests still uses the PHP built-in server, and the module that attaches to the existing admin is still PHP 7.

The next post is about the API dying only in CI after this move. It came down to a single Node version difference.
