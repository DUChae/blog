---
title: "I shipped an editing layer in six days, then decided to rebuild the editor from scratch"
description: "An editing UI on top of a legacy editor made it to production, but one editor per block kept pages heavy, and saving plain HTML made it hard to use AI. Why I started a new page editor, and…"
translatedFrom: 2026-12-15
source: obsidian
---

In the previous series I put an editing screen on top of a legacy Summernote editor without changing the editor itself. It took six days and it went to production. But there was still no way to put a list of recent board posts in the middle of a page.

Some problems could be solved by layering and some could not. This post is about deciding to build a new editor because of the second kind. It is a record of work in progress, not yet in production.

> **Summary**
> Problem: rendering an editor for every block made pages heavy, Summernote's own features were hardly used anymore, and the saved HTML was hard to work on with AI.
> Decision: build a new editor with one editor per page that saves JSON. I decided first not to do free positioning by coordinates or any server work.
> Now: in a test app with no server, I have confirmed 6 of the 7 criteria for the first version. Checking Korean input on Windows remains.

## There were three reasons to build a new one

**An editor had to be rendered for every block.** The old editor is a tool for editing one piece of text, but the site builder started one per block and used them together as a page editor. More blocks meant more editors, and pages became too heavy.

**There was less and less point in using Summernote.** Its built-in features had limits, so I built the features I needed one by one and attached them. Over time I stopped using the original features and used only the custom ones. The editing screen still loads the unused features too: 28 files, 684KB gzipped.

**What got saved was plain HTML, which made it hard to use AI.** An HTML string does not keep, as a defined structure, where a section ends or what is a heading. So I decided to change the saved format to JSON. This is an example simplified for explanation.

```json
{
  "type": "Section",
  "props": {
    "rows": [
      { "type": "Heading", "props": { "level": 2, "content": "공지사항" } },
      { "type": "BoardLatest", "props": { "source": "notice", "count": 5 } }
    ]
  }
}
```

Names and values show what is a heading and what is a board. A setting like "the 5 latest posts of the notice board" fits as it is, so this also solves the board widget problem from the beginning. I have not built a feature that edits this JSON with AI yet. For now I have put in place a format that makes it possible.

The 684KB was measured with `gzip -9` before I started the new one, and it excludes jQuery. The previous series ended without numbers to compare against. This time I measured the weight of the editing screen first. User metrics can only be measured after it reaches production.

## There were two options

One was to keep layering on the current editor. The other was to build a new one.

| | Keep layering | Build new |
| --- | --- | --- |
| Unit of editing | One editor per block | One editor per page |
| What gets saved | HTML | Structured JSON |
| Features that already work | Keep using them | Have to be built again |
| Existing pages | Open as they are | Need a separate way to move over |

Building new clearly costs more. But all three reasons sit at the foundation of the editor, so I decided to build new.

The diagram below shows where the saved content goes. Look at how the editing screen and the public page use the same components.

```mermaid
flowchart LR
  A[One editor] --> B[Page JSON]
  B --> C[Public HTML]
  D[Same components] --> A
  D --> C
```

## Before building, I decided what not to do

I am building this alone with AI coding tools. I decide what to build and check the results, and most of the implementation is done by AI. Before any code I wrote the priorities and the scope on one page.

The priorities are three lines.

1. Code that is easy to change, on a solid foundation
2. Use open source with a large ecosystem and write as little as possible myself
3. The customer's editing experience

I also wrote down what I would not do.

- **Free positioning by coordinates.** Placing elements anywhere is permanently out. Sections contain rows and columns, and elements only move between other elements.
- **Server and admin screens.** This time I build only the editor. Saving uses browser storage, and the board uses fake data.
- **Moving existing data.** Converting old pages to the new format is out of scope.
- **External requests at runtime.** The editor does not depend on an external CDN or server.

The criteria for the first version took seven lines: stack sections, change column layouts, move elements, edit text and photos, add a board widget, check desktop and mobile, and turn the saved JSON into public HTML.

## What I gained and what I gave up

So far I have confirmed six of the seven lines in the test app. The remaining one is editing text and photos. The automated tests pass, but I have not checked the finished version with a real Korean input method on Windows, so I left it unchecked.

I also measured the weight again.

| | Old editing screen | New editor |
| --- | --- | --- |
| JS and CSS loaded on open | 684KB | 412.2KB |

Both are `gzip -9` totals. For the new value I opened the built test app in Chromium and added up only the files requested in the first six seconds. The two editors do not have the same features, so this should not be read as the result of optimizing the same feature set.

I gave things up as well. The text effects and icon editing that worked in the old editor are not in the new one yet. Pages made earlier cannot be opened in the new editor either. Until the new one reaches production, the old editor has to stay in use.

The next post covers the first decision that came out of the second priority. I will write about testing, against nine conditions, whether to write drag editing myself or use open source.
