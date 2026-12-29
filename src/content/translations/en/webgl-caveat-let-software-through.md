---
title: "I Asked Slow WebGL to Fail and It Passed: Why My Intro Checks the Renderer Name"
description: "I rebuilt a first-visit intro in three.js and wanted to skip it without GPU acceleration. The WebGL option meant to fail on poor performance let software renderers through in my environment…"
translatedFrom: 2026-12-29
source: obsidian
---

I rebuilt an intro that plays only on the first visit as a three.js scene. To skip it on machines without GPU acceleration I turned on a WebGL option, and the scene kept playing anyway.

> Problem: The home page is locked while the intro plays. The scene still played to the end in environments that draw 3D on the CPU.
> Cause and fix: The `failIfMajorPerformanceCaveat` option did not filter out software renderers in my test environment. I now check the renderer name directly.
> Result: Over five runs each in headless Chromium, the median time the page stayed locked went from 6.1 seconds to 1.8 seconds.

## The home page waits for the intro

The intro covers the home page and blocks scrolling while it plays. So the lock had to be released even if the scene stalled or a file never arrived.

I left that to timers, not frames. This is simplified code.

```ts
// Time limit while the scene is being prepared
let endTimer = setTimeout(finish, 2500);

import("./introScene")
  .then(async ({ createIntroScene }) => {
    const scene = await createIntroScene(canvas);
    clearTimeout(endTimer);
    endTimer = setTimeout(finish, 4100); // Scene length
    scene.play();
  })
  .catch(finish);
```

It does not wait for the last frame to be drawn. Browser tests also confirmed that the lock is released with WebGL turned off, with the 3D file blocked, and with a file that never arrives.

The remaining problem was software rendering. Headless Chromium in my development environment has no GPU attached, so the CPU draws the 3D instead. Drawing 3D on the CPU can also block the main thread while the page is locked, so I decided to skip the scene in such environments.

## The option was on, and the context was still created

WebGL has an option that looks made for this. With `failIfMajorPerformanceCaveat` on, creating a context fails in environments where performance would be much worse. A failure would reach the `catch` above and end the intro, so one line seemed to be enough.

But the scene still played after I added it. While writing this post, I created a context with the option on and printed the renderer name. This was headless Chromium 159 running in WSL.

| Launch option | Result with the option on | Renderer |
|---|---|---|
| Default | Created | SwiftShader |
| `--use-angle=swiftshader` | Created | SwiftShader |
| `--use-angle=gl` | Created | llvmpipe |

SwiftShader and llvmpipe are both software renderers that draw on the CPU. The option filtered out none of the three. The browser decides what counts as a "major performance caveat." I did not find out why this one let them pass.

## I refused it by name

I kept the option and added a second check on the renderer name of the created context. This is simplified code too.

```diff
  const renderer = new WebGLRenderer({
    canvas,
    failIfMajorPerformanceCaveat: true,
  });
+ if (isSoftwareRendered(renderer)) {
+   renderer.dispose();
+   throw new Error("Intro needs hardware-accelerated WebGL");
+ }
```

```ts
function isSoftwareRendered(renderer: WebGLRenderer) {
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|basic render/i.test(String(name));
}
```

The `catch` that was already there handles the thrown error. I did not need a new path for skipping.

The cost is that this relies on a list of names. If a renderer is not on the list, or the browser hides the name, the scene plays as before. The timers still release the lock in that case.

## The number I first wrote down did not come back

On the day of the work I recorded that "a page locked for 17.8 seconds went down to 1.6 seconds." Each was a single measurement. When I measured again on the deployed page for this post, 17.8 seconds never came up.

This time I alternated between playing the scene and skipping it, five runs each. For the runs that play it, the test hid the renderer name to get past the check.

| Time the page stayed locked | Median | Range |
|---|---|---|
| Scene plays | 6.1 s | 5.4 to 8.7 s |
| Skipped by name | 1.8 s | 1.1 to 3.5 s |

These are from headless Chromium using SwiftShader on a 4-core PC, with other work running at the same time.

My notes also said that "the page was locked because the main thread was blocked." In the new runs, the 4,100 ms timer fired at 4,100 to 4,105 ms. The end timer was not late in these measurements, and most of the difference came from not playing a 4.1 second scene. Rendering did not get faster. I removed a scene that did not need to be watched.

Skipping still leaves the page locked for more than a second because of when the check happens. A script in the first HTML locks the page right away, but the renderer name is checked only after the 3D code and seven images have been downloaded. Visitors who will skip the scene download those files too. In one of the five runs this preparation went past 2.5 seconds, and the time limit timer ended the intro. I have not yet moved the check ahead of the downloads.

I have not yet confirmed how smooth the scene is on PCs and phones with a GPU, or whether real PCs with GPU acceleration turned off report the same names.
