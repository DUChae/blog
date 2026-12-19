---
title: "So customers can edit AI-made blocks, the generator now writes editor-part JSON before HTML"
description: "The HTML blocks the server generated every night were code blocks in the new editor, which customers cannot edit. I changed the generator to write editor parts (section JSON) first, and to…"
translatedFrom: 2026-12-19
source: obsidian
---

The block library had 78 server-made blocks, and in the new editor every one of them was a "code block". Customers cannot change the layout or colors of a code block, and in the draft contract for the production block list, code blocks are shown only to head-office staff.

> **Summary**
> Problem: every generated block was HTML, so in the new editor it was a code block that customers could not edit.
> Decision: write section JSON made of editor parts first, and keep HTML with a reason only when the design cannot be built from parts or the JSON cannot pass the same check the editor uses.
> Result: both part blocks and HTML blocks passed the editor's bundle checker. I have not yet measured the success rate with a real model.

## The same block was two different things in the editor

As I described in part 20, the server generates blocks every night. Until now the output was always one chunk of HTML. For the old editor of our in-house web builder, that was enough.

The new editor splits blocks into two kinds. One is the part block: a section, its rows, and the headings, text and photos in each cell, written as JSON. Customers can change the text, photos, color scheme and layout in the editor. The other is the code block: raw HTML inserted as is. It can look like anything, but customers cannot edit its CSS.

So as long as the generator produced only HTML, the blocks piling up every night were of little use to customers. The editor and the generator live in separate repositories, so we started by writing down what the two would exchange and in what shape.

## There were three paths

I had to pick one of three ways to build a block.

| Option | Can customers edit it | Designs it can express | Problem |
|---|---|---|---|
| HTML only, as before | No | Almost all | Cannot go on the customer-facing list |
| Part JSON only | Yes | Only what part layouts can do | No overlapping layouts, special decoration, or motion beyond the defined set |
| Part JSON first, HTML with a reason when that fails | Mostly | Almost all | Two generation paths, and checking costs time and money |

I also had to decide where to run the check. The JSON the model writes has to actually open in the editor, but the generator backend is Python and the editor's rules are written in TypeScript (zod).

Exporting a JSON Schema and checking in Python was an option, but converting the editor's schema to JSON Schema drops finer rules such as link addresses. The editor's code says so in a comment. That could produce "passed here, won't open in the editor".

## Parts first, checked by a file the editor builds

I took the third path. For the check, the editor builds its renderer and validator into a single Node file, and the generator runs that file inside the capture container it already had (an isolated Node container it runs for taking screenshots). The backend gets no new Node runtime, and the check uses the same rules the editor uses when saving.

Here is how one block gets made. Follow the arrows and you will find three places where it falls back to HTML.

```mermaid
flowchart TD
    A[Server picks category, layout, colors] --> B{Layout parts cannot build?}
    B -- yes --> H[HTML block + reason grid]
    B -- no --> C[Model writes section JSON]
    C --> D{Model says parts cannot do it?}
    D -- yes --> H2[HTML block + model's reason]
    D -- no --> E{Check with the editor's file}
    E -- pass --> S[Save as part block]
    E -- fail --> F{Rewrites left out of 2?}
    F -- yes --> C
    F -- no --> H3[HTML block + failure note]
```

The first path is the case we know in advance. Two of the layouts the server can pick, staggered zigzag rows and a masonry photo grid with varied heights, cannot be built from part layouts. Rather than pay for an attempt that will fail, those go straight to HTML.

The second path is the model's call. The prompt says: if the core of the design is an overlapping layout, a grid of more than five cells, motion or interaction beyond the defined set, or special decoration, write a reason instead of JSON. The reason is one of five fixed values and is saved with the HTML block. The prompt also says small decoration may be dropped, to try to keep minor details from pushing a block to HTML.

The third path is when the JSON keeps failing the check. The validator returns the path of each wrong field with a reason in Korean, and the generator sends that back to the model together with the current draft. There are at most two rewrites. Here is that loop, trimmed (simplified).

```python
for attempt in range(MAX_SECTION_REWRITES + 1):  # first try + 2 rewrites
    reason = fallback_reason(completion)
    if reason is not None:
        raise SectionFallback(reason, fallback_code_reason(completion))
    try:
        section, _ = await check_section(completion)  # check with the editor's file
        return json.dumps(section, ensure_ascii=False, indent=2)
    except SectionRejected as error:
        if attempt == MAX_SECTION_REWRITES:
            raise SectionNotCreated(" / ".join(error.errors[:5]))
        completion = await fix_up(completion, error.errors)  # send draft + errors back
```

If the render service cannot be reached, or the rewrites run out, the night's block is not left empty: it is made as HTML with a "section failed" note. As first written, that case could have saved no block at all for the night; review caught it and I changed it. The cost limit is 3 dollars per block, shared by the section attempts, the rewrites and the HTML generation.

## What we gained and what we gave up

Gains first. New blocks are part blocks by default, and every block that stays HTML carries one of the five values saying why it is not parts. Because the check matches the editor's, the bundle for the production editor passed the editor-side bundle checker: 2 part blocks and 2 HTML blocks (a bundle built from test blocks).

Before running that checker, one problem surfaced. When I fed the generator's HTML blocks to the editor's code block check, both a block from the current generator and an old test block failed. The editor requires a scope class like `ui-scope-…` on the outermost element, and the generator had no code that added it. For now the class is added only at export time, and I recorded the limit: if the same block is placed twice on one page and someone edits one copy's CSS, the change can leak into the other copy.

What we gave up is just as clear. First, generation now depends on the capture container. If it cannot be reached, no part blocks come out, only HTML. One check took about 0.4 seconds and about 78 MB of memory in its own Node process (one example section, measured locally). So I capped it at two at a time; the rest wait up to 5 seconds and then get a "busy" response.

Every time the editor's part rules change, the render file has to be rebuilt and copied in, and the schema copy shown to the model has to change with it. A test checks that both come from the same editor commit. The 78 existing blocks will not be converted in bulk; new blocks will be generated from now on. Blocks that really need it are converted one at a time with a "convert to JSON" button.

The biggest gap is real results. This whole path was verified with fake model responses and test blocks. I have not yet measured how many tries a real model needs to write valid JSON from the schema, or how many blocks end up as HTML. To compare, I added a temporary setting that can choose "JSON only" or "HTML only".
