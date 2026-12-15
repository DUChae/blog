---
title: "Why text typed before the editor loaded disappeared: the placeholder accepted typing"
description: "Two of 83 tests failed, and it turned out to be real text loss, not just a flaky test. The cause was a placeholder shown while the editor file loads. CSS could not block it, so I locked the…"
translatedFrom: 2026-12-15
source: obsidian
---

After merging a branch I ran the full test suite, and 2 of 83 tests failed. The code had been reported as fully passing before the merge. One of the failing tests types ` edited` at the end of some text and saves, and those characters were missing from the saved result.

> **Summary**
> Problem: text I typed and saved was sometimes missing from the saved result.
> Cause: a placeholder shown while the editor file loads accepted typing, and what was typed there was thrown away when the editor appeared.
> Fix: I locked the canvas with `inert` until the editor appears. I ran 5 related tests 20 times each, and all 100 runs passed.

## The test failed only sometimes

This editor is being built on Puck, which I adopted in part 2. I worked with AI coding tools on the implementation, and it is still a test app that is not in production.

First I checked whether the newly merged code was to blame. I ran the 4 flaky tests 15 times each, 60 runs on the old code and 60 on the new code. The old code failed 5 times and the new code failed 9 times.

The problem was already in the old code. These counts were not enough to tell whether the new code made it worse. I could have rerun the tests until they passed and moved on, but the symptom was typed text not being saved, so I decided to find the cause.

## Typing worked even before the editor appeared

My first guess was wrong. Puck has code that does not pass on text changes when the focus is on another field, so I suspected a moment when the focus was out of step. I ran it more than 100 times with different typing intervals and view switches, and the text was there every time.

So I stopped guessing and recorded what happened. I used Playwright's `page.route` to insert logs into the built editor file and ran the test 80 times. The text disappeared 33 times. Inserting the logs made the file arrive later, which made the failure more frequent.

The 5 cases I inspected all had the same order. The editor appeared after the typing had finished.

Puck splits out its text editor, Tiptap, and loads it later. Until then it shows a placeholder in the same spot. The placeholder is `contenteditable`, so it takes a cursor and accepts typing, but it is not connected to the saved data.

In the diagram below, look at where the typed text gets cut off.

```mermaid
sequenceDiagram
  participant U as User
  participant F as Placeholder
  participant E as Text editor
  participant S as Saved data
  F->>U: Shows the text and a cursor
  U->>F: Types edited
  Note over F,S: Not connected, so nothing is passed on
  E->>F: File arrives and takes its place
  S-->>E: The text from before typing
  E->>U: The typed text is gone
```

I confirmed it by delaying the editor file by 3 seconds on purpose. Text that read `둘째 edited` before the file arrived went back to `둘째` after it arrived. The slower the connection, the longer this window is, so real users could run into it too.

## CSS could not block it, so I locked the canvas with inert

At first I gave the placeholder `pointer-events: none`. That failed twice. First it was overridden by an `!important` rule in Puck, and even after I won with `!important` of my own, characters still got in. In Chromium, the cursor landed in the placeholder even though the click passed through it.

Blocking clicks and blocking editing were different things. So I put `inert` on the whole canvas document. `inert` refuses focus as well as clicks, so entering with Tab is blocked too. This is a simplified version of the real code.

```diff
+function CanvasGuard({ children, document: doc }) {
+  useLayoutEffect(() => {
+    const sync = () => {
+      const loading = doc.querySelector(".rich-text[contenteditable]");
+      doc.body.inert = loading !== null;
+      if (!loading && doc.querySelector(".ProseMirror")) observer.disconnect();
+    };
+    const observer = new MutationObserver(sync);
+    observer.observe(doc.body, { childList: true, subtree: true });
+    sync();
+    return () => { observer.disconnect(); doc.body.inert = false; };
+  }, [doc]);
+  return <>{children}</>;
+}
```

It locks the canvas while the placeholder is visible and unlocks it when the placeholder is gone. The editor file only needs to load once, so the watching also ends after the real editor appears.

I also changed the test so it does not depend on luck. The new test holds the editor file back while it clicks and types. It checks that the text stays the same, then releases the file and checks that text typed afterwards is saved.

## The flaky tests passed all 100 runs

| | Before | After |
| --- | --- | --- |
| Repeated runs of the flaky tests | 9 of 60 failed | All 100 passed |
| Typing before the editor appears | Shows up, then disappears | Not accepted |
| Typing after the editor appears | Saved | Saved |

These were measured in Linux Chromium. Before the fix it was 4 tests run 15 times each, and after the fix it was 5 tests, including the new one, run 20 times each. The full suite of 102 tests also passed.

Not all 9 failures had this cause. A heading test that was flaky alongside it was a different bug. When you pressed Enter in a heading, the focus was released only in the next frame, so the text typed next was attached to the front of the heading. The test typed `첫줄`, pressed Enter, then typed `둘째`, and got `둘째첫줄`. I fixed that in the same change by releasing the focus right away.

In return, the canvas cannot be clicked until the editor appears. No message is shown while it is locked. I chose a canvas that does not respond for a moment over text that shows up and then disappears.

Some things remain. Right after the first text is added to a page that had none, the property panel on the side can also show a placeholder briefly, and the panel is not locked yet. Characters typed within 200ms before saving may also be lost. A heading was once saved with its end cut off, but I have not confirmed the cause.

The next post is about the storage format. I measured, side by side with the original, whether a designed block can be rebuilt without accepting CSS for styling values.
