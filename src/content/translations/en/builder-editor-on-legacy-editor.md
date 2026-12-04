---
title: "The editor's init code lived outside the repository: putting an editing UI on a legacy editor"
description: "The editor's init code and save endpoint sat outside the repo. How I layered a click-and-drag editing UI onto a legacy Summernote module with MutationObserver and XHR wrapping."
translatedFrom: 2026-09-18
source: obsidian
---

The post editor in the site builder was plain Summernote 0.8.18. To move a paragraph or swap an image you had to open the HTML and edit it by hand, and only people who knew that could touch the layout. The toolbar with dozens of buttons and the modal dialogs had plenty of features, but to the site owner it felt less like an editor and more like a developer tool.

This editor is not a standalone app. It is the module inside a large website-builder product that owns the post-editing screen, and the server assembles it with a single include line when it renders the page. The same assets run on top of several customers' site skins, each with its own layout and CSS. So the goal was not "build an app" but **"build a part that does not break the product it is fitted into."**

> **Summary**
> Position: not a standalone service, but an editing module assembled with one include line inside a large website-builder product.
> Constraint: the editor initialization code and the body save endpoint were outside the repository, and other features on the same screen managed editing state on their own.
> Decision: instead of finding and changing the initialization code, I observed the screen state and attached to it, and I dropped the drag library and implemented dragging myself.
> Result: with no build tools, I put twenty-odd features into a 4,488-line static-asset plugin, without changing a single line of the existing block editing and AI revision features (6 working days, 33 commits). After finishing the work I applied it to the production service. I have not yet measured quantitative indicators such as the actual abandonment rate.

## I was handed one Lego brick

The first thing I did on this project was not write code but check the boundaries. A part inside a large product has little freedom. It is not enough that the screen I built runs without problems; it has to run the same way on a hundred other sites.

| Constraint | What I confirmed | What I decided |
| --- | --- | --- |
| Editor core | Several manual patches are layered on it, so it cannot be replaced wholesale | Do not touch core files; attach only through a plugin |
| Initialization code | The `.summernote({...})` call site is outside the repository and I have no access | Watch the screen state instead of changing options |
| Body save | I do not know the request/response format of the save endpoint, and I have no access | Wrap the request and infer only whether it succeeded |
| Other features on the same screen | Block drag and AI revision manage editing state independently | Read their state classes only; never write to them |
| Build environment | No build tools and no package manager | Ship only static assets loaded with a `<script>` include |

This table became the basis for every later judgment. The only things I could change were new files in the skin folder and one include line, so the design had to stay inside that.

This is all the code that goes into the product. Adding a modification time to the asset URL was the whole deployment.

```php
<!-- The post-editing screen's slot in the skin: a single include -->
<?php include __DIR__ . '/editor/editor.php'; ?>
```

```php
<?php $v = filemtime(__DIR__ . '/editor/editor.js'); ?>
<link rel="stylesheet" href="/skins/editor/editor.css?v=<?= $v ?>">
<script src="/skins/summernote/summernote.js"></script>
<script src="/skins/summernote/lang/summernote-ko-KR.js"></script>
<script src="/skins/editor/editor.js?v=<?= $v ?>"></script>
```

The load order has a reason. If the order core → locale → plugin is wrong, the plugin registration function cannot find `$.summernote` and returns silently. No error appears, and the screen-switch buttons and the draft-save UI simply never show up. After losing a day to that order once, I pinned it in a comment and made the registration check catch a wrong order.

## I removed the old toolbar and let people edit on the screen itself

The old screen was a toolbar with dozens of buttons at the top and modals that appeared when you edited an image, link, or table. To change anything you first had to open the code or hunt for the right button.

Building a new toolbar was impossible because I could not change the initialization code. Instead I slipped three screen-switch toggles in next to the undo button and watched the toolbar from there. When a duplicate code-view button appeared, I removed it as it came, and legacy buttons that overlapped the new flow were hidden with CSS. I did not delete the legacy buttons; the new UI stood in front and the rest stepped back.

Editing happens next to the target instead of in a modal. Hovering an element brings up a border, a tag label, and a "settings" button, and the settings panel attaches beside that element. Clicking an image opens a crop window, colors are picked in place, and icons are swapped by searching a list. The crop, code formatting, and color tools load only while editing.

I wrote the look from scratch instead of painting over the legacy default styles. Colors, spacing, radii, and borders are variables that follow the screen's light/dark setting, and floating panels use a translucent glass background so they do not cover what is behind them. The style file is 1,357 lines.

## Instead of finding the initialization code, I watched the screen

To show overlays and handles I have to know whether the editor is currently editable. Normally options or a callback tell you that, but I could not see that code.

So I read the signals already on the screen. The block-editing feature was toggling five classes on a certain element when editing turned on and off. Watching those class changes with `MutationObserver` told me whether editing was active. I did not change a single line of the existing code.

```javascript
// In the real code I stripped the internal class names and kept only the skeleton.
const EDIT_ON = ['block-toolbar-open', 'block-selected', 'block-dragging'];
const root = document.querySelector('.blockList');
let active = false;

const isEditing = () => EDIT_ON.some((name) => root.classList.contains(name));

new MutationObserver(() => {
  const next = isEditing();
  if (next === active) return;          // Same state, do nothing
  active = next;
  overlay.setEnabled(next);             // Turn the overlay, handles, and panels on and off together
}).observe(root, { attributes: true, attributeFilter: ['class'] });
```

I used the observation in one direction only. If we wrote those five classes, the two features would tread on each other's state and flicker. Read-only, no such conflict.

Saving the body works the same way. I cannot call the save endpoint directly, but I can know that the editor uses `XMLHttpRequest` or `fetch` to save. I wrapped both functions once and identified save requests by whether the request body contains this editor's HTML.

```javascript
const open = XMLHttpRequest.prototype.open;
const send = XMLHttpRequest.prototype.send;
const isSaveUrl = (url) => typeof url === 'string' && /save/i.test(url);

XMLHttpRequest.prototype.open = function (method, url, ...rest) {
  this.__url = url;                        // Keep it to judge later together with the request body
  return open.call(this, method, url, ...rest);
};

XMLHttpRequest.prototype.send = function (body) {
  if (isSaveUrl(this.__url) && looksLikeEditorHtml(body)) {
    this.__requestBody = body;
    this.addEventListener('load', () => judgeSave(this));  // Only infer success/failure
  }
  return send.call(this, body);
};
```

The judgment looks at four things: the response code is 2xx, the body is under 200 characters, there is no error message, and the request body contains this editor's HTML. If any one fails, I record "not saved". Telling someone to press save again is better than telling them it was saved when it was not. With the debug flag in `localStorage` on, the grounds for the judgment show in the console.

## The overlay is recalculated every frame

I drew a border and tag label on the hovered element and floated a "settings" button. At first I computed coordinates on mousemove and scroll events, and the button lagged behind after a CSS transition finished or when the layout shifted.

So I tied the coordinates to frames instead of events. Inside `requestAnimationFrame` I ask `elementFromPoint` every frame what is under the pointer right now.

```javascript
let queued = false;
let pointer = { x: 0, y: 0 };

document.addEventListener('mousemove', (event) => {
  pointer = { x: event.clientX, y: event.clientY };
  if (queued) return;                    // Compute once per frame
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const under = document.elementFromPoint(pointer.x, pointer.y);
    const next = pickTarget(under) ?? (inRetainZone(pointer) ? current : null);
    if (next !== current) setTarget(next);
    else if (next) follow(pointer);       // Same target: refresh coordinates only
  });
});
```

There was also the problem of the target disappearing while the cursor moved toward the button. Judging by "what is under the pointer" every frame hides it in the empty gap between the element and the button. I added a "retain zone" that expands the target rectangle by 40px and kept the target inside it. I confirmed with a range check that the coordinates are not recomputed across 60 scrolls.

## I removed the drag library

At first I attached dragging with a sorting library. Then a bug appeared where "only the handle moved and the target stayed put". The cause was that the library clones the element during a drag and applies `transform` to the clone. An element with `transform` becomes the containing block for `position: fixed` inside it. The handle that should float relative to the screen was moving relative to the clone.

Instead of piling up exceptions to work around the library's behavior, I built only the behavior I needed.

```javascript
function moveElement(target, x, y) {
  const parent = target.parentNode;
  const siblings = [...parent.children].filter((node) => node !== target);
  const flexOrGrid = ['flex', 'grid'].includes(getComputedStyle(parent).display);
  const before = flexOrGrid
    ? siblings.find((node) => x < node.getBoundingClientRect().left + node.offsetWidth / 2)
    : null;
  parent.insertBefore(target, before ?? null);   // Change only the sibling position
}
```

The handle is attached to `body` from the start, and only its coordinates are updated. Put it inside the target element and it gets carried along when the content is saved. That decision is the subject of the next post.

Some things were given up. Moving between multiple containers and auto-scroll had to be managed by hand, and the convenience the library gave for free is gone. But every behavior our screen actually needs works, with no exceptions.

## The editing screen has three modes

The editing screen is split into desktop, mobile, and code modes. Mobile mode uses a 320–768px iframe, and the width is adjusted with presets, a number input, and handles on both sides. The default is 375px. The iframe is there so the site's media queries respond to the actual width.

I picked only six libraries: a code editor, a code formatter, image cropping, image compression, notifications, and a color picker, all MIT licensed. All of them load only in editing mode. On the visitor's screen, neither the editor nor the upload code is loaded at all.

## The price of attaching

Attaching by observation leaves the legacy untouched but leaves things unconfirmed.

- If initialization happens through another path, the toolbar filter does not apply.
- If the save request format differs from what I expect, the "saved" judgment can be wrong.
- If the existing block feature changes its state classes, the overlay turns off with it.

I could not confirm the first two, so they stayed as "needs check". The third I blocked by ignoring the existing state changes during a drag and constraining the coordinates inside the block boundary.

Not writing down an unconfirmed thing as confirmed was the only safety net of this approach.

What changed was not the feature list but the way people use it. A screen where only people who knew code could touch the layout became one where the site owner looks at it, drags it, and fixes it. I expected that lowering the barrier that required touching HTML would also reduce the number of people who start editing and give up. But how much effect that had, I have not measured yet. I won't put a number on it until I measure the editing start rate and the mid-way abandonment rate from production logs.

The next post is about the quietest failure of all: the editing UI that gets saved into the body.
