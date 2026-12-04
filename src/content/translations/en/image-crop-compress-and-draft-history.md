---
title: "Base64 images were being baked into the HTML and the DB: crop, compression, and drafts"
description: "Base64 images made every post megabytes. Reverting to the upload path, cropping and compressing in the browser, and keeping 20 drafts on the device."
translatedFrom: 2026-09-30
source: obsidian
---

The image replacement feature was simple at first. Read the file, make a small preview, turn it into a Base64 string, and put that in the `<img>` source. No server needed, and no upload failures.

Real use exposed the problem. Each image carries hundreds of KB of string, that string goes into the post HTML, and the HTML is stored in the DB. A post with a few images reached several MB of stored data. The approach I chose for convenience made the content heavy.

> **Summary**
> Problem: Base64 images were stored as is in the HTML and the DB, and a single post grew to several MB.
> Decision: reuse the existing upload endpoint, and for images over 1MB, compress in the browser to a max side of 2560px and about 2MB.
> Result: the body keeps only a short URL, and an 11.4MB photo cropped 1:1 was stored at 2310px and 1.5MB (measured in a real browser).

## Reverting to upload

I could not write new server code. Instead I decided to call the upload endpoint that already existed. Store only the URL from the response, and the body gets short while the server manages the images.

For site detection I read a value the page already prints. This feature is deployed to several sites, and an image has to go to that site's storage. I did not hard-code a site ID. The principle that a part has to work out its own environment applied here too.

The response format was not clean. A normal response sometimes came with a warning message mixed in, the same request was sometimes rejected, and sometimes the response itself was broken. So I stopped trusting the response text and checked the result.

```javascript
async function upload(file, original) {
  for (const candidate of [file, original]) {          // On failure, try once more with the original
    const form = new FormData();
    form.append('file', candidate, candidate.name);

    const text = await (await fetch(UPLOAD_URL, { method: 'POST', body: form })).text();
    const lastLine = text.trim().split('\n').pop().trim();   // The warning comes mixed in at the front
    if (!/^https?:\/\/|^\//.test(lastLine)) continue;

    if (await imageLoads(lastLine)) return lastLine;   // Check that it actually opens
  }
  throw new Error('UPLOAD_FAILED');
}

function imageLoads(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}
```

The compressed and cropped copies lack the original's metadata, so the same request sometimes came back with a warning mixed in. Still, if the address is alive, it is a success from the user's side. I looked at the result, not the response text.

## Cropping and compression happen in the browser

Clicking an image opens the crop window. You can lock a ratio or crop freely, and rotate. Pressing save splits two ways depending on the file size.

```javascript
// Over 1MB: shrink the long side to 2560px and the size to about 2MB
const compressed = await imageCompression(file, {
  maxWidthOrHeight: 2560,
  maxSizeMB: 2,
  useWebWorker: true,
});
```

Compression runs in a web worker, so the editing screen does not freeze while a large photo is processed. If it fails, I upload the uncompressed original and only tell the user the image is large. I judged that better than blocking the edit.

GIF is left out of this path. Cropping and compressing loses the animation. Keeping the original is better than turning a moving image into a still one.

These are the values I checked in a real browser. An 11.4MB photo cropped 1:1 came out at 2310px and 1.5MB. I checked four upload failure responses (normal, warning mixed in, rejected, broken response) the same way.

## Libraries load only in editing mode

I use six libraries: cropping, compression, a code editor, a code formatter, notifications, and a color picker. All MIT licensed. Loading them always would mean visitors download them too. Code a reader of the post needs none of.

So the scripts are injected dynamically at the point editing mode is confirmed. Before the editor screen opens, there is no request at all. On the visitor's screen, neither the editor nor the upload code loads.

## Drafts live on the device, 20 versions

If the site owner has ever closed a window in the middle of writing, they know what this is worth. When changes stop for 800ms, it saves automatically to device storage.

It saves on the device rather than the server for a reason. We cannot call the body save endpoint, and there is no server version API. Instead it lives in a safe place that does not collide with someone else's save flow, and works independently of the save judgment.

```javascript
const DRAFT_KEY = 've:draft';
const MAX_VERSIONS = 20;

function scheduleDraft(html, kind) {
  clearTimeout(timer);
  timer = setTimeout(() => saveDraft(html, kind), 800);   // Once after typing stops
}

function saveDraft(html, kind) {
  const versions = readVersions();                        // Newest first
  versions.unshift({ kind, at: new Date().toISOString(), html });
  const trimmed = versions.slice(0, MAX_VERSIONS);

  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(trimmed));
  } catch {
    // Over quota: drop the oldest half and try once more
    localStorage.setItem(DRAFT_KEY, JSON.stringify(trimmed.slice(0, MAX_VERSIONS / 2)));
  }
}
```

Size accounting was not something I could gloss over. One version holds tens of KB of body HTML, and much more if older posts with images still as Base64 are mixed in. Twenty versions can reach the roughly 5MB browser storage limit, so I added a branch that drops the oldest half on quota errors. Swallowing the failure quietly leads to someone closing the window thinking the draft was saved.

Each version records what kind of save it was: automatic, manual, a backup right before a restore, or the state reflected on the site. Before restoring, the current content is backed up first, so a wrong restore can be undone.

The history modal shows a screen preview and the code together. The preview is drawn in an isolated iframe where scripts do not run. A script mixed into a saved post must not run in the preview.

## How do you know it was saved

The hardest part was knowing "it was reflected on the site". I did not know the request format of the body save endpoint, so I could not receive a success signal directly.

So I wrapped the request and judged it. If the request body contains this editor's HTML, the response is 2xx, the body is under 200 characters, and there is no error message, I count it as saved. If any one of those is ambiguous, I record "not saved".

This judgment can be wrong. I picked the direction because the impact on the user is asymmetric. Saying it was not saved when it was costs one more press; saying it was saved when it was not loses the post.

The badge shows the time of the last save, and the screen warns if you try to leave the page with unsaved changes. The draft means it is not lost entirely, but letting someone leave without a warning is a different problem.

## What's left

The draft lives only on the device. Continuing on another device needs a server version API. There is no such API right now, so history continues only in the same browser.

The next post is about how this screen coexisted with the block drag and AI revision already on it, and about the features I built and then deleted.
