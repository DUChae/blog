---
title: "The link dialog's Insert button could not be clicked for 60 seconds, because the formatting toolbar existed twice"
description: "I added a link button and Ctrl+K to the text formatting toolbar. Two dialogs opened, and the Insert button kept detaching from the page whenever the test tried to click it. The same editor…"
translatedFrom: 2026-12-21
source: obsidian
---

I added a "link" button to the formatting toolbar so headings and text could carry links. Pressing it opens a small dialog, you pick an address, and you press "Insert". When I ran the tests, two dialogs opened. After I cut that down to one, the test spent 60 seconds failing to click "Insert" and timed out.

> **Summary**
> Problem: one Ctrl+K opened two link dialogs, and the buttons inside the dialog detached from the DOM every time the test tried to click them.
> Cause: the same editor had two formatting toolbars attached (the right panel and the one over the canvas), and the dialog lived inside a toolbar component that Puck re-renders.
> Result: once the dialog was drawn in its own React root outside the toolbar and only one could open at a time, both E2E tests passed (local Chromium).

## The failure message changed three times for one button

The editor uses the Puck 0.24.2 rich text field, which runs Tiptap 3.35.2 inside. Puck draws the formatting toolbar in two places: the toolbar in the right properties panel (`renderMenu`) and the small toolbar that appears when you select text on the canvas (`renderInlineMenu`). I put the link button in both.

The first failure was "button not found". The canvas toolbar lives inside the canvas iframe, and the test was looking in the outer document. That was the test's fault, so I made it look inside the iframe.

The real problems started with the second failure. When I reopened the link with Ctrl+K, Playwright stopped like this.

```text
Error: strict mode violation: getByRole('dialog', { name: '링크 고치기' }) resolved to 2 elements
```

The third came after I cut it down to one dialog. I picked an address and pressed "Insert", and the test kept finding the button and losing it until time ran out.

```text
- element is visible, enabled and stable
- scrolling into view if needed
- element was detached from the DOM, retrying
Test timeout of 60000ms exceeded.
```

No person ran into this while using the editor. I saw it in tests while building the feature. But in a dialog whose button keeps being recreated, a person could also lose the button mid-click.

## The same editor had two ears attached

Why two dialogs opened was obvious once I reread the first version. The link button component attaches a key listener to the editor DOM (`editor.view.dom`) to catch Ctrl+K. With two toolbars, the same element gets two listeners.

As the diagram shows, one key press reaches both listeners.

```mermaid
flowchart LR
  K[One Ctrl+K] --> D[Editor DOM]
  D --> A[Listener of the panel toolbar link button]
  D --> B[Listener of the canvas toolbar link button]
  A --> W1[Dialog 1]
  B --> W2[Dialog 2]
```

The first version called `event.stopPropagation()`. But that only stops the event from moving up to parent elements. Other listeners on the same element still run.

Why the button detached was not clear at a glance. So I wrote a probe that counted, for 0.5 seconds after opening the dialog, the removed DOM nodes that contained a button. The count was 3. Opening the dialog alone removed nodes containing buttons three times.

The first version kept the dialog's open state inside the link button component and drew the dialog into `document.body` with `createPortal`. A portal only moves where it appears on screen. Inside React it is still a child of the toolbar. When the toolbar re-renders or unmounts, the dialog is recreated or disappears with it.

Opening the dialog with `showModal()` moves focus from the editor to the dialog. The removed-node count confirmed that Puck re-renders the formatting toolbar around this time. I did not track down which line inside Puck does the re-rendering.

## I moved the dialog out of the toolbar and let only the first listener open it

The fix went two ways. The dialog was detached from the toolbar component and drawn in its own React root, and Ctrl+K is handled only by whichever listener gets it first. Below is a shortened version of the real code.

```diff
-  const [open, setOpen] = useState(false);
-  if (event.ctrlKey && event.code === "KeyK") {
-    event.preventDefault();
-    event.stopPropagation();
-    setOpen(true);
-  }
-  {open && createPortal(<LinkDialog editor={editor} close={() => setOpen(false)} />, document.body)}
+  if (!event.ctrlKey || event.code !== "KeyK" || event.defaultPrevented) return;
+  event.preventDefault(); // the second listener stops here
+  openDialog(editor, menu);
+
+function openDialog(editor, menu) {
+  if (document.querySelector(".text-link-dialog")) return; // only one at a time
+  const host = document.body.appendChild(document.createElement("div"));
+  const root = createRoot(host);
+  root.render(<LinkDialog editor={editor} menu={menu} close={() => setTimeout(() => { root.unmount(); host.remove(); })} />);
+}
```

With `defaultPrevented`, the two listeners don't need to know about each other. When the first one calls `preventDefault()`, the later one sees the flag and backs off. `stopImmediatePropagation()` could also stop the second listener, but then every other listener on the same element stops too.

The separate root had a cost. A new root sits outside the editor's React context, so it can't read the site menu list. So the button component reads the menu and passes it to the dialog as a value.

There was a small extra. I first named the button "링크 (Ctrl+K)", and an existing test that checks for English text on the editor screen caught it. The name stayed "링크" (link), and the shortcut moved to the shortcut table in the help dialog.

## What the two tests protect

There are two new tests. The first selects text, sets an outside address with the button, then checks that clicking the link while editing does not open a new window, that Ctrl+K reopens it as "edit link" and removing works, and that a link to one of my pages is saved as a menu-number address. The second checks that with no text selected the button is off and Ctrl+K opens nothing.

| Check | Result |
| --- | --- |
| The 2 link tests | Passed |
| Related E2E run together | 39 passed |
| Full E2E before push | Only 2 pixel comparisons unrelated to links failed, passed again after the fix |

All of these ran in local Chromium. I did not run them in Firefox or Safari.

Some things remain. If you press "Insert" while typing a wrong address in the link dialog, the error shows but the last valid address goes in. I noted it in the code as a known limit. And rewriting menu-number addresses inside text into real addresses at visit time is the server's job, so I put it on the list to hand to the server owner.
