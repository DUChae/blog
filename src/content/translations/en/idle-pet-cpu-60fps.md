---
title: "My desktop pet was using 23% of one core in normal use"
description: "The pet on my taskbar was using 23% of one core in normal use. The cause was CSS animations that never stopped, and advancing them only 4 times a second at rest brought it down to 4 to 8.5%…"
translatedFrom: 2026-12-07
source: obsidian
---

I was in the middle of adding a lot of motion to the desktop pet that lives on my taskbar. Before adding more, the CPU was measured, and the pet was already using 23% of one core. After some work on the animations it measured 1 to 2%, but it turned out the pet was not on the screen.

> **Summary**
> Problem: The pet used about 23% of one core even in normal use (one 20-second measurement).
> Cause: Turning things off one by one showed that most of it came from CSS animations that kept running while the pet rested. The new glow made no visible difference.
> Result: Drawing only 4 times a second at rest brought it to 4 to 8.5% (four 2-minute averages, 4-core PC).

## Why is a resting pet busy?

This pet is a Windows app built with Tauri. The character is drawn in SVG, and CSS animations handle the movement. An AI coding tool wrote the code and took the measurements. I asked for it not to use too much CPU.

The pet breathes and blinks even when it stays still. Measured together with its screen processes, it used 23.4%. On top of that, a glow was about to be added so it would show up on dark screens.

## Why the 1 to 2% was not trusted

First, `steps()` was added to the breathing so it moved in jumps. After installing, it measured 1.3 to 2.0%. It had dropped more than ten times even with the new glow, which was too good.

So the next check was whether the pet was really being drawn. A capture of just the pet window was blank, and the page opened through a debug port had no character in it either. The console had this error.

```text
state not managed for field `pet` on command `get_status`.
You must call `.manage()` before using this command
```

The same round of work had changed the pet to read its size from the settings before drawing. The page loaded before the app was ready, so that request was rejected. In the browser test with fake responses the request always succeeds, so it never showed up there. The fix was to create the windows after the app state is ready.

## Turning things off one by one

With the pet visible, styles were turned off one at a time and measured again for 12 seconds each.

| State | Total CPU (of one core) |
| --- | --- |
| As is | 14.5 to 20.7% (3 runs) |
| Only the glow off | 18.2 to 28.5% (2 runs) |
| Only the animations off | 3.0 to 5.6% (2 runs) |
| Both off | 5.1% (1 run) |

The PC was in use during the measurements, so the numbers vary a lot. The pet was being dragged at the end of the run that gave 28.5%. Even so, the difference was clear: turning off the glow did not lower it, and turning off the animations did.

It was 14.5% at rest even with `steps()` in place. The value changes only now and then, but the animation itself is still running, so it seems it did not rest as much as hoped. I did not check this inside the browser.

## Pause them and advance by hand

So the animations are now paused, and a timer moves their time forward a little at a fixed interval. The CSS stays as it is, and the Web Animations API only takes over playback.

```ts
// Simplified from the real code. Values are draws per second
const FPS = { idle: 4, nap: 4, sit: 4, think: 8 };

const timer = setInterval(() => {
  for (const a of svg.getAnimations({ subtree: true })) {
    a.pause();
    a.currentTime = Number(a.currentTime ?? 0) + 1000 / fps;
  }
}, 1000 / fps);
```

This does not apply to short moves like dancing or somersaults. When the pet switches to one of those, the timer is cleared and `play()` makes it smooth again.

It started at 6 times a second at rest and 10 while typing, which averaged around 10%. Then those were lowered to 4 and 8, and the smooth transition of the eyes following the cursor was removed. The app also checks the position less often while the cursor is still.

## Before and after

| Situation | Before | After |
| --- | --- | --- |
| Normal use | 23.4% (20 seconds, 1 run) | 4.0 to 8.5% (2-minute averages, 4 runs) |
| Playing across the whole screen | Feature did not exist | About 33% (2-minute averages, 2 runs) |

These add up the app and its WebView2 processes, with one core counted as 100%. On a 4-core PC, normal use is around 1 to 2% of the whole CPU. The measurement length and what the PC was doing differ between before and after, so this is not a precise comparison.

In return, the pet looks a little choppy at rest. When I am away and it roams the whole screen, it still uses 33%. That stops after 5 minutes at most, and it can be turned off in the settings.

If a performance number suddenly gets much better, first check that the program is still doing its job. This time, the fastest pet was the one that drew nothing.
