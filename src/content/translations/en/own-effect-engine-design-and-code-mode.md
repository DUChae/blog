---
title: "I built an effects engine instead of adding AOS: how not to overwrite someone else's transform"
description: "Why I built the scroll effects engine instead of adding AOS, which overwrites the site's transform: individual CSS properties, AOS conversion, and code mode."
translatedFrom: 2026-09-30
source: obsidian
---

A scroll effect where content rises into view takes five minutes with a library. On this product I did not spend those five minutes. There is one reason: **the library overwrites someone else's site motion.**

> **Summary**
> Problem: AOS uses `transform` for reveal effects. If the site already uses `transform` for something else, only one of the two survives.
> Decision: build it directly with individual CSS properties (`translate`, `scale`, `rotate`) and `IntersectionObserver`, and convert existing `data-aos-*` code into our effects.
> Result: 14 reveal effects, 8 hover effects, 6 emphasis effects, each playing once, respecting reduced motion. If the script fails, the content simply shows.
> Also: the color, radius, and image settings panel, and code mode with CodeMirror and Prettier — three tools the editor uses.

## Why I could not add the library

The project included one example block file. Inside it were the CSS and JS of AOS 2.3.1 and an `AOS.init()`. A button in the same block computed and set its own `transform` to follow the mouse.

The problem is that the two pieces of code use the same property. AOS's reveal effects start with `transform: translate3d(...)`. If the site uses `transform` on the same element for hover zoom or mouse tracking, only the last one written survives.

The result is quietly wrong whichever side wins.

- If our effect wins, the site's motion dies.
- If the site wins, the effect does not show.
- Depending on order, it wobbles from frame to frame.

The editor did not come in to beat someone else's CSS. Keeping that site's motion was the priority. On top of that, AOS's last official release was in 2018.

So I built the effects myself, with exactly one rule: **do not use `transform`.** Move with `translate`, size with `scale`, rotate with `rotate`. These three properties compose separately from `transform`, so they do not touch the site's `transform`.

| Collision | What the library did | What we did |
| --- | --- | --- |
| The site's `transform` (hover zoom) | Overwrote it and killed the site's animation | Use only individual properties |
| Inline `transform` (JS mouse tracking) | Overwrote each other every frame | Avoided for the same reason |
| Playback tied to scroll position | Computed on every scroll event | Play once with `IntersectionObserver` |
| Pages already carrying `data-aos` | AOS handled them | Converted to our equivalent effects |

## Effects are stored as five attributes

The effect chosen in the editor is stored as attributes, not classes. Reveal is `data-ve-fx`, hover is `data-ve-fx-hover`, emphasis is `data-ve-fx-loop`, plus one each for speed and delay.

The preview classes (`ve-fx-demo`, `ve-fx-in`, `ve-fx-hover`) are removed right before saving. This follows the rule from part 2: remove what we made from the saved copy.

Instead of writing separate keyframes per effect, I only mapped names to variables.

```css
/* Effect name → keyframe variable. Only translate for movement, scale for size, rotate for rotation. */
[data-ve-fx="rise"]     { --ve-fx-name: ve-fx-rise; }
[data-ve-fx="reveal"]   { --ve-fx-name: ve-fx-reveal; }
[data-ve-fx="zoom-in"]  { --ve-fx-name: ve-fx-zoom-in; }
[data-ve-fx="flip-up"]  { --ve-fx-name: ve-fx-flip-up; }

/* Speed and delay are variables too. No class per combination. */
[data-ve-fx-speed="fast"] { --ve-fx-dur: .45s; }
[data-ve-fx-speed="slow"] { --ve-fx-dur: 1.2s; }
[data-ve-fx-delay="400"]  { --ve-fx-delay: .4s; }

@keyframes ve-fx-rise  { from { opacity: 0; translate: 0 20px; } }
@keyframes ve-fx-reveal { from { clip-path: inset(100% 0 0 0); scale: 1.06; } }
@keyframes ve-fx-flip-up { from { opacity: 0; rotate: x 60deg; } }

/* Play once. Easing and the default 0.7s live in variables. */
[data-ve-fx].ve-fx-in {
  animation: var(--ve-fx-name) var(--ve-fx-dur, .7s) cubic-bezier(.16, 1, .3, 1) var(--ve-fx-delay, 0s) both;
}
```

The reason for variables is the number of combinations. Fourteen reveal effects times 3 speeds times 5 delays as classes would produce 210 rules. With variables, 14 and 3 and 5 is enough.

## Play once, and just show it if it fails

The part I was most careful about is "when the script fails". The effects engine works by hiding content and then revealing it, so if the script dies halfway, the content could stay invisible forever.

So I postponed the hiding condition until the script is ready. When the script runs normally it adds a `ve-fx` class to `<html>`, and from then on the CSS rule `html.ve-fx [data-ve-fx] { opacity: 0 }` is live. With no script, or a failed one, the class is never added and the content shows from the start.

```javascript
function initEffects() {
  adoptAos();                                  // Turn data-aos code into our effects
  const nodes = [...document.querySelectorAll('[data-ve-fx]')]
    .filter((el) => !el.closest('.note-editable'));  // Turn effects off in the body being edited

  // No observer support, or the user turned on reduced motion: hide nothing.
  if (!nodes.length || !('IntersectionObserver' in window)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  nodes.forEach((el) => { if (el.getAttribute('data-ve-fx') === 'words') splitWords(el); });
  document.documentElement.classList.add('ve-fx');   // Content hides only after this line

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('ve-fx-in');
      observer.unobserve(entry.target);              // Play once
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

  nodes.forEach((el) => observer.observe(el));
}
```

`rootMargin` and `threshold` trim 8% off the bottom of the screen so an element barely poking in at the edge does not start. It starts when at least 12% is visible.

Staggered reveal did not change the DOM. I read the child order with `:nth-child`, set only a delay variable, and let items rise at 90ms intervals. Past twelve elements, the value is pinned to the twelfth.

Word reveal is the one exception. Moving each word at a different moment requires splitting the text into words, so on the visitor's screen only, text nodes are split into `span`s. The stored HTML does not change. This is a compromise. Per-word delay was not possible without touching the DOM.

Scroll-linked effects turn on only in browsers that support them. With `animation-timeline: view()` support, the effect progresses with the scroll; without it, it falls back to the rise effect. To imitate something the browser cannot do, I did not compute scroll events every frame.

## Pages built with AOS still look right

Some users have already built their site with AOS. Telling them "pick your effects again" is not acceptable, so I read the `data-aos` attribute and convert it to our effect with the same meaning.

```javascript
// The real code holds 27 AOS names. Only some are shown here.
const AOS_MAP = {
  'fade-up': 'fade-up', 'fade-down': 'fade-down', 'fade-left': 'fade-right',
  'slide-up': 'fade-up', 'slide-down': 'fade-down', 'slide-left': 'fade-right',
  'zoom-in': 'zoom-in', 'zoom-out': 'zoom-out', 'flip-up': 'flip-up'
};

function adoptAos() {
  if (window.AOS) return;                     // If the site already uses AOS, step aside
  document.querySelectorAll('[data-aos]:not([data-ve-fx])').forEach((el) => {
    const fx = AOS_MAP[el.getAttribute('data-aos')];
    if (!fx || el.closest('.note-editable')) return;
    el.setAttribute('data-ve-fx', fx);
    const delay = parseInt(el.getAttribute('data-aos-delay'), 10);
    const duration = parseInt(el.getAttribute('data-aos-duration'), 10);
    if (delay > 0) el.style.setProperty('--ve-fx-delay', Math.min(delay, 3000) + 'ms');
    if (duration > 0) el.style.setProperty('--ve-fx-dur', Math.min(duration, 3000) + 'ms');
  });
}
```

I did two things on purpose.

- **If AOS is already there, step aside.** Two engines moving the same element twice is the worst outcome.
- **Clip time values at 3 seconds.** A value of 10 seconds from a site means the user stares at a blank screen for 10 seconds.

Conversion covers only the 27 AOS names. I do not reproduce the full AOS effect set. Effects I don't have were mapped to the nearest motion.

## Color, radius, images: the design panel

After effects comes shape. Pressing "settings" beside an element opens a 720px panel. A "PC only" badge sits at the top of the panel. Mobile values are handled in the settings panel of the separate preview.

| Item | Control | Value stored |
| --- | --- | --- |
| Radius | One slider moving all four corners (1px steps, up to 100px and beyond) | Store only the changed value in px. Percentages or different per-corner values keep the original CSS |
| Alignment and width | Selection list | Written only into the PC width rules |
| Image fit | 6 display ratios, fill or show all, 9 focal points | `aspect-ratio`, `object-fit`, `object-position` |
| Background image fit | Fit, 9 focal points, 4 repeat modes | `background-size`, `position`, `repeat` |
| Elements inside a container | Layout direction (row wrap or column), gap (px) | Written only into the container's rule |
| Pin hover | A switch in the toolbar | Not stored. A state that is on only while editing |

Spacing editing was deleted in the previous post. Instead I kept the container's gap and the radius. Rather than spacing, where changing one value moves the surrounding layout, I kept two values whose result is predictable.

The radius slider does one more thing. If the existing value is a percentage or differs per corner, the original CSS stays until the slider is touched. Returning the slider to its original spot also restores the original value. Turning a `border-radius: 50%` the user set into our `24px` is not editing but overwriting.

### Colors kept the default palette; only "custom" changed

For colors I left Summernote's default palette as it was. What changed is one button, "custom". The browser's default color window looks different on every OS and browser, and it is hard to give it an accessible name.

So I intercept only that button's click and open Coloris. The important part is that we do not apply the chosen color ourselves. We only hand the value to Summernote's original path.

```javascript
// This has to be caught before Summernote's click handler, so listen in the capture phase.
document.addEventListener('click', (e) => {
  const button = e.target.closest('.note-color-select[data-event="openPalette"]');
  if (!button || !openColorPicker(button)) return;
  e.preventDefault();
  e.stopPropagation();
}, true);

function openColorPicker(button) {
  const picker = button.closest('.note-dropdown-menu').querySelector('#' + button.dataset.value);
  if (!picker) return false;
  const context = $(button).closest('.note-editor').prev().data('summernote');
  context?.invoke('editor.saveRange');          // Save the selection first so it is not lost

  colorField.dispatchEvent(new MouseEvent('click', { bubbles: true }));  // Open Coloris
  colorTarget = { picker, context };
  return true;
}

// When Coloris confirms a value, hand it back to Summernote's original apply path.
colorField.addEventListener('change', () => {
  const target = colorTarget;
  colorTarget = null;
  if (!target || !/^#[0-9a-f]{6}$/i.test(colorField.value)) return;
  target.context?.invoke('editor.restoreRange');
  $(target.picker).val(colorField.value).trigger('change');   // Refresh the chip + foreColor
});
```

This way undo, saving, and selection restore all behave exactly as Summernote did. Write our own code to apply the color and we have to take responsibility for those three again.

For the same reason, the A−/A+ font size on the overlay uses Summernote's command. I added one thing. Buttons that change size by 1px get repeated presses. If each click stacked an undo step, the user would press Ctrl+Z twelve times to undo twelve increases.

So consecutive clicks within one second are grouped into one change. Only the first click announces the start of a change, and one second after the last click it commits as a single step. Starting another action in the meantime commits immediately without waiting. Otherwise the undo order flips.

### Why I did not trust the response when replacing an image

"Replace image" in the panel uses the existing upload address. The problem is the response. The legacy server can send a PHP warning mixed into a successful response. With a warning mixed in, the whole response is not an address.

So I do not put the response straight into `src`; I go through three steps.

- Strip tags from the response and treat **only the last line** as the address.
- Create `Image()` with that address and check that it **actually loads**. Loading within 15 seconds passes; if the server is slow and 15 seconds pass, move on without waiting.
- If the compressed copy fails, **re-upload the original once**. Getting the image in matters more than compression quality.

The upload request also sends the site ID the page already has. The same code runs on several customer sites, so an image uploaded to another site's storage becomes a problem for that site's space and permissions.

## Code mode: what one format button needs

Code mode uses CodeMirror 5. I added syntax colors, line numbers, the current line, 2-space indent, line wrapping, an expanded window, Tab and Shift+Tab indent, and Esc to close. There is also a button that jumps to the selected element's code. Pick an element in the body and switch to code mode and it highlights that part and moves the cursor there. When the code changes, the highlight is cleared. Leaving a highlight in the wrong place sends the user to the wrong spot.

"Format code" uses Prettier 3. I started with js-beautify. But formatted JS sometimes behaved differently from the original. When an object literal comes on the line after `return`, automatic semicolon insertion turns it into `return;` and the object is discarded. If the formatter joins that line break, it becomes `return {ok:true}` and from then on it returns an object. Running it showed the return value changing from `undefined` to an object. Changing options made no difference.

Making code pretty must not change what the code means, so I replaced the formatter with Prettier. The settings I chose:

- 2-space indent, 100 columns, one attribute per line
- `htmlWhitespaceSensitivity: 'css'` — interpret whitespace between inline elements according to the CSS display mode. Line-breaking a link or bold text inside a sentence adds a space that was not there. This setting prevents that.
- Whitespace inside `<pre>` stays. Indentation in a code block is content.

```javascript
const result = await window.prettier.formatWithCursor(before, {
  parser: 'html',
  plugins: ['html', 'postcss', 'babel', 'estree'].map((name) => window.prettierPlugins[name]),
  tabWidth: 2, printWidth: 100, singleAttributePerLine: true,
  htmlWhitespaceSensitivity: 'css', embeddedLanguageFormatting: 'auto',
  cursorOffset: cm.indexFromPos(cm.getCursor())        // Pass the cursor position along
});

// If the user edited the code or closed the screen during formatting, throw the result away.
if (disposed || cm !== activeEditor || cm.getValue() !== before) return;

cm.operation(() => {
  // Replace everything at once so undo is a single step.
  cm.replaceRange(result.formatted, { line: 0, ch: 0 }, cm.posFromIndex(before.length), 've-format');
  cm.setCursor(cm.posFromIndex(result.cursorOffset));  // Move the pre-format cursor to its new position
});
```

I added four safeguards here.

| Situation | Handling |
| --- | --- |
| The user edits the code during formatting | Do not apply the result; say "press again" |
| Code that is already formatted | Just say "this code is already formatted" |
| Syntax error | Keep the original and report the erroring line number |
| The button is pressed again during formatting | Disable the button and change it to "formatting…" |

Making undo a single step comes from calling `replaceRange` once. Replacing line by line turns one format into dozens of undo steps. The cursor moves to the position `formatWithCursor` returns. Leave the pre-format position and the cursor sits on the wrong line.

The checks passed: 9 for code formatting, 11 for the code workspace, 6 for asset loading, and 2 for plugin registration.

## Visitors get only the engine

Of all this, what reaches the visitor is only the effects engine and the responsive corrections. The editor, upload, CodeMirror, Prettier, and crop tools load only for the site owner. If the editor file loaded for visitors too, the editing UI and the upload address would be exposed as they are.

The effects engine lives in the visitor file for the same reason. Effects have to be seen by visitors, so it cannot live in the editor file; it lives in a file unrelated to the editor and is sent to both visitors and editors.

Deployment is uploading files, so caching is an issue. I append the file's modification time to the asset URL with `?v=` so a fresh upload makes browsers fetch the new file instead of the old one. Other sites' URLs were untouched.

On save I remove `contenteditable` from video wrappers. While editing, the wrapper is locked so the cursor does not go inside the video; if that attribute stays in the saved copy, the trace of editing remains on the visitor's screen.

## Tradeoffs

- The full AOS effect set is not reproduced. Only 27 names convert to our effects. Effects I don't have were matched to the nearest motion.
- Word reveal changes the DOM on the visitor's screen. The stored content is the same, but copying text or another script reading the characters can see the `span`s.
- Scroll-linked effects are smooth only in browsers that support them. The rest fall back to the rise effect.
- The editor's effect preview is simplified. Word reveal does not split words while editing and shows a rise instead. That is the choice not to touch the saved copy.
- The real combination with a site's CSS and JS has to be checked in a browser. What I checked is collisions between our own effects.
- Formatting does not enforce 100 columns. It will not cut a string or a long attribute value just to fit the line.

The next post is the last of this series: what I left unconfirmed, and the 30 kinds of checks that stayed outside the repository.
