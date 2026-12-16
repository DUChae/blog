---
title: "I moved CSS to load later and the first screen did not shrink by even 0.0KB"
description: "The first screen went 0.2KB over its 400KB budget, so I made some CSS load separately, but the number did not move. The culprits were that the bundler splits chunks by module and that the p…"
translatedFrom: 2026-12-16
source: obsidian
---

After adding a new feature, the first screen measured 400.2KB. The budget is 400KB. So I changed the header and footer CSS to load later, measured again, and it was still 400.2KB.

> **Summary**
> Problem: Adding fields to the site document pushed the first screen to 400.2KB, over the 400KB budget.
> Cause: The CSS I wanted to move lived in the same file as other CSS the first screen needs, and the package entry file re-exported it.
> Fix: I split the CSS out behind its own export path and let only the renderer use that path. The first screen dropped to 397.3KB.

## 0.2KB over

This editor keeps a 400KB budget on first screen weight. It is the gzip -9 total of the JS and CSS that the built `index.html` loads statically, and `pnpm measure` fails if it goes over. It is a different measure from what the browser actually receives on open.

I gave an AI coding agent the job of adding menu, logo and business info fields to the site document. The feature was done, but the report said the weight was 400.2KB. It had started at 399.7KB.

The agent also measured how much each part added. These are rough numbers, taken by reverting only that file.

| Where it grew | Roughly |
| --- | --- |
| Site document validation rules (zod) | 0.3KB |
| Header logo and footer business info row | 0.1KB |
| Canvas wiring | 0.05KB |

The validation rules go into the first screen whole, so there was nothing to trim there. So the plan was to remove something large that was already on the first screen. The base CSS that draws the header and footer on the canvas was about 3.4KB gzipped.

## Loading it later changed nothing

The renderer is already a separately loaded chunk. It contains a heavy HTML sanitizing library, so it was kept off the first screen. The canvas receives header data after this renderer arrives.

So I made the canvas take the header CSS from the renderer too. Until the renderer arrives, the header and footer are not drawn at all. But the measurement was still 400.2KB.

The cause was module granularity. The bundler splits chunks by module, which means by file. The file holding the header CSS also held the page body CSS, and the body CSS is required on the first screen. The whole file went into the first screen, so the header CSS inside it stayed too.

Splitting the header CSS into a new file did not help either, because the package entry file re-exported it like this. This is simplified from the real code.

```ts
// components package entry file (simplified)
export { pageCSS, siteCSS } from "./styles";
```

The editor imports several components from this entry file. Since the entry file is on the first screen, every file it re-exports comes along too.

In the diagram below, see which path brings the header CSS into the first screen.

```mermaid
flowchart LR
  A[Editor first screen] --> B[components entry file]
  B --> C[styles file]
  C --> D[Body CSS]
  C --> E[Header CSS]
  F[Renderer chunk, later] --> E
```

No matter that the renderer uses the header CSS later, as long as even one path on the top side exists, it stays on the first screen.

## Removed from the entry file and exported separately

I moved the header CSS to a new file and stopped exporting it from the entry file. Instead, the package got one subpath.

```diff
 // components/package.json
-  "exports": "./src/index.tsx",
+  "exports": { ".": "./src/index.tsx", "./site-css": "./src/siteStyles.ts" },

 // components entry file
-export { pageCSS, siteCSS } from "./styles";
+export { pageCSS } from "./styles";

 // renderer
+import { siteCSS } from "@builder/components/site-css";
```

Now the only path to the header CSS is through the renderer. The canvas gets that CSS after the renderer chunk arrives and then draws the header and footer. The package name is changed for this post.

Instead of an unstyled header flashing and then changing, it now appears later. The header data comes from the same renderer chunk, so a header drawn before that would have been empty anyway.

## From 400.2KB to 397.3KB

| | First screen |
| --- | --- |
| Before adding fields | 399.7KB |
| After adding fields | 400.2KB |
| Only taking CSS from the renderer | 400.2KB |
| Removed from entry file, exported via subpath | 397.3KB |

These are `pnpm measure` numbers. Earlier the same day I had cut it once with a similar approach, making the site panel and style fields load on open, which took it from 405.7KB to 397.3KB.

The published HTML did not change. A test compares the hash of the header, footer and CSS output from the commit before the fields were added against the current output, and they matched.

There are costs. On first open, the canvas header and footer appear late, until the renderer chunk arrives. I did not measure that delay. The package now has two entry points, so every new piece of CSS needs a decision about which one exports it.

The lesson is one thing. Even with a dynamic `import()`, the size does not drop if a path to the first screen remains through the same module or an entry file. Before moving something, check who imports that module.

Since then the pages panel and site settings dialog have landed, and it is now 399.3KB. That leaves 0.7KB under the budget, so nearly every next feature has to load on open.
