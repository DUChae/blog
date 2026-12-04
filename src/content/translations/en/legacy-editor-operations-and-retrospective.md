---
title: "A save format missing from the docs, 30 kinds of checks left outside the repository: operating limits and a retrospective"
description: "The save format was undocumented and 30 check scripts stayed outside the repo. What I could and could not verify after six days on a legacy editor."
translatedFrom: 2026-09-30
source: obsidian
---

The features went in within six days. After that I finished development, applied it to the production service, and it is in use now. This post is about what is left after handing it over that way: judgments left unconfirmed, security checks, things I could not test, and tasks that remained after going live.

> **Summary**
> How it ships: static assets in the skin folder plus one include line, and a manual deployment that appends the modification time to the asset URL.
> Limits: save success is inferred by wrapping the request, and the 30 check scripts live outside the repository, so they cannot be reproduced.
> Scope: development finished and applied to the production service. I have not yet measured the number of editing users, time saved, or change in abandonment rate.

## Deployment is uploading files and one line

This editor is not a standalone service but a module inside a large product, a website builder. When that product renders a page it assembles the module into the post-editing screen with one include line, and the same assets go out to several customer sites. So deployment is not the whole product but the assets in the skin folder and that one include line.

This environment has no CI and no deployment pipeline. Upload static files to the skin folder and add one include line on the skin page. That is all.

Cache handling is manual too. I append the modification time to the asset URL as a query so old files do not show after a deploy. It goes only on the URLs of sites that use the new assets; other sites' URLs stay as they were.

```php
<!-- After a deploy the modification time on the asset URL splits the cache automatically -->
<script src="/skins/editor/editor.js?v=<?= filemtime(__DIR__ . '/editor/editor.js') ?>"></script>
```

Rollout is split by site. The editor runs only on sites that use the new assets, and the visitor split and the upload and link checks turn on only there. Done this way, the output of sites not yet rolled out stays exactly as before this work. After development I applied it to the production service, and it is in use now.

## Save success is an inference

I touched on this a few times in the series, but I'm writing it once more from the operations side. I never confirmed the request format of the body save endpoint. It was outside the repository, and I had no permission to see it.

So the save judgment wraps the request and infers.

```javascript
function judgeSave(xhr) {
  const okStatus = xhr.status >= 200 && xhr.status < 300;
  const smallBody = (xhr.responseText ?? '').length < 200;   // Short when it is JSON
  const noErrorText = !/error|fail|denied|exception/i.test(xhr.responseText ?? '');
  const hadOurHtml = looksLikeEditorHtml(xhr.__requestBody);

  return okStatus && smallBody && noErrorText && hadOurHtml;
}
```

All four conditions must hold to show "saved". If it is ambiguous, I record "not saved". That is because the cost of a wrong judgment is asymmetric.

I did not hide that it is an inference. With the debug flag on, the result of the four conditions is visible in the browser console. Once the real save format is known, that judgment can be replaced with an exact signal.

## Security checks

The editor handles HTML the user enters, and it runs in the same DOM as the outside page. So I set boundaries in a few places.

| Target | Restriction |
| --- | --- |
| Link address | Allow only http, https, mailto, tel, and internal paths |
| Image upload | PNG, JPG, GIF, WEBP, 10MB or less |
| Icon SVG | Reject `script`, `foreignObject`, `on*` attributes, and `javascript:` values |
| Visitor screen | Do not load editing or upload code, and remove editing attributes from video iframes |
| Saved body | Remove the `contenteditable` attribute |

The link check is based on the address that will actually open, not the text shown on screen. Put the user's string straight into `href` and a single `javascript:` can hand over editing rights.

```javascript
const SAFE_PROTOCOL = /^(https?:|mailto:|tel:|\/|#)/i;

function safeHref(input) {
  const value = String(input).trim();
  // First strip input that dodges the protocol check with control characters or padding
  const normalized = value.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, '');
  return SAFE_PROTOCOL.test(normalized) ? value : null;
}
```

The visitor split mattered most. If the script carrying the editing feature loads for visitors too, the editing UI appears in the browser of someone without editing rights and the upload address is exposed. So visitors get only the responsive correction script.

## I tested, but could not keep the tests

The repository had no test runner and no package configuration. Without build tools, bringing in a test framework was also out of scope.

Instead I built 30 check scripts in a temporary folder using Node's VM and a DOM stand-in. Each script holds 2 to 14 checks. Features with a screen involved were checked separately with real browser automation. The four cases: icon replacement, effects, light and dark switching, and upload failure.

A stand-in check looks like this. Read the plugin file in the VM, run it, and imitate only the DOM APIs needed, at minimum.

```javascript
const source = fs.readFileSync('editor.js', 'utf8');
const context = vm.createContext({
  window,
  document: fakeDocument(),      // Only querySelector, createElement, classList implemented
  requestAnimationFrame: (fn) => fn(),
  localStorage: fakeStorage(),
  console,
});

vm.runInContext(source, context);
const editor = context.__editorForTest;   // A handle the plugin exposes for checks

expect(editor.toSavableHtml(sampleHtml)).not.toContain('ve-');
```

The problem is that **these checks were never committed to the repository**. They were in a temporary folder, so the next person cannot run the same checks, and there is no way to catch a regression when changing a feature. This is the most regrettable part of the project.

## What I could not measure

Let me split what I can say with numbers from what I cannot.

- I can say: 6 working days, 33 commits (31 mine), 4,488 lines in the new plugin, 1,357 lines of styles, 30 check scripts and 4 real-browser checks.
- I cannot say: how many users edited, how many edits, how much time was saved, how the abandonment rate changed.

The last four had no measuring instrument. I did not collect usage logs separately after going live. I would like to write "it got several times faster", but without grounds it is better not to.

The work was designed to lower the barrier that required touching HTML and to reduce the number of people who start editing and give up. That intention can be written as a narrative, but how much the real abandonment rate dropped stays as `[needs check]`. I won't put a number on it until I measure the editing start rate and the mid-way abandonment rate from production logs.

## Retrospective

**What went well.** I kept the principle of attaching by observation without touching someone else's code, to the end. I removed the dated toolbar and modal-centered editing and turned it into a screen where you drag elements and configure them in place. Instead of painting over fixed styles, I wrote a new stylesheet following design tokens and light/dark, and put settings beside elements rather than in modals. The existing block drag and AI revision still worked after this work, and the problem of editing UI mixing into the saved body was pinned down with checks. I put it on the production service as is.

**What I regret.** The checks are outside the repository, so they cannot be reproduced or handed over. Because I could not confirm the real initialization and save format, some features stayed as "needs check". For a long stretch I had no access to a browser, and the stand-in checks from that period cannot guarantee real rendering.

**What comes next.** First, put the checks in the repository and settle the command that runs them. Then collect real-usage metrics from production logs, confirm script execution in the mobile iframe, and share drafts across devices (which needs a server version API).

## Closing the series

One sentence runs through all seven posts. **When you build on code you cannot change, you have to prove with checks that you did not change it.** Attaching by observation protects the legacy at the price of bringing the responsibility for verification to my side. How far I carried that responsibility and where I could not is what this series records.

And the value of this work was in the boundary, not the feature list. It went into a large product as one piece without breaking other sites, and it turned a screen you could only edit if you knew code into one you look at and fix. How much that change held on to users, I have no numbers yet. On the next project I want to start by measuring that number.
