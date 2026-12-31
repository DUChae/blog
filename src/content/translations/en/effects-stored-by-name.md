---
title: "I stored 89 effects by name only, so customers and the AI pick from the same list"
description: "How I decided to put CSS and motion into a web builder that saves pages as JSON. Why the document holds only an effect name and a strength, how non-developers choose, how the AI uses the sa…"
translatedFrom: 2026-12-31
source: obsidian
---

The editor saves pages as JSON. That left no good way to add things like a wave-shaped edge or text that appears as you scroll. Only staff could write section CSS, and customers had just a few effects to choose from.

> **Summary**
> Problem: Customers don't know CSS, and once code goes into the JSON, nobody can edit it safely.
> Solution: The document stores only the effect name and its strength. The CSS and scripts stay in our code.
> Result: Customers and the AI pick from the same 89 effects. Customers also get 11 ready-made sets. It is not deployed to production yet.

I set the direction and scope of the feature, and left the implementation to an AI coding agent.

## What do other web builders put in the JSON?

After widening the list of effects, I looked at the public docs and source of other web builders. There were two broad ways to store motion.

| Web builder | What it stores |
| --- | --- |
| Wix (`@wix/interact`) | An effect name first, and keyframes when no name fits |
| Elementor | A choice from a fixed list of entrance names |
| Webflow | Values for when, what, and how things move |

Storing values gives freedom. In return, it needs someone who can work with a timeline. Our editor already stored entrance effects by name. It is an editor for non-developers, so I widened that approach, and the comparison showed it belongs to the first group.

## Only a name and a strength stay in the document

A section with a strong wave edge is saved like this. I kept only the relevant parts.

```json
{
  "type": "Section",
  "style": { "edge": "wave", "edgePower": "strong", "effect": "fade-up" }
}
```

When the page is rendered, the CSS for that name is attached. This is the flow.

```mermaid
flowchart LR
  A[Customer clicks a tile] --> C[Save name and strength]
  B[AI picks a name] --> D{In the list?}
  D -->|Yes| C
  D -->|No| E[Not accepted]
  C --> F[Renderer attaches the CSS]
```

The benefit is that effects can be fixed later. If I refine the wave shape, existing pages use the new shape the next time they are rendered. Customer documents are not touched.

Each section has eight slots for effects: cards, headings, photos, buttons, background pattern, top edge, entrance, and mouse hover.

## Sets come before the eight slots

Listing 89 effects at once makes choosing hard. So I put 11 sets at the top, with names like "Calm", "Elegant", and "Modern". One click on a set fills several slots together, and you change only the ones you don't like.

In the screen below, the buttons at the top are the sets and the slots are under them. The chosen slot shows both "wave" and "strong".

<img src="/images/vault/effects-panel-e6493ba0.png" alt="effects-panel" loading="lazy" />

The small pictures in the tiles are not drawn separately. They apply the same CSS as the public page to a small sample. When an effect changes, its tile changes too, so the two are less likely to drift apart.

## Soft, normal, strong instead of numbers

At first each effect had one fixed value. Comparing with other web builders showed that we had no way to adjust the details.

Instead of a field for pixels or seconds, there are three steps. Soft is 0.5 times the base value and strong is 1.7 times. Motion is handled by multiplying one CSS variable. This is simplified code.

```diff
 [data-effect="fade-up"]:not(.is-in) {
-  transform: translateY(32px);
+  transform: translateY(calc(32px * var(--power, 1)));
 }
```

Without the variable the factor is 1, so pages that were already saved look the same. From left to right: soft, normal, strong.

<img src="/images/vault/effects-three-strengths-8e2d5053.png" alt="Neon cards, tinted cards, a blurred background pattern and a wave edge compared side by side at soft, normal and strong" loading="lazy" />

The same rule did not fit every effect.

- Effects with no distance, such as a plain fade, change their duration. Strong moves more slowly.
- Effects that crop a photo into a circle or an arch have a fixed shape, so they have no strength.
- Background patterns that spread color widely stop at 46% intensity. Any stronger and the text could become hard to read.

## The AI also picks names only

I did not let the AI write CSS. It gets the same list the customer sees, with descriptions, and picks only names and strengths. A name outside the list fails the format check, so it is not saved as is.

It did not work right from the start. When I asked for a wave edge and a typing heading together, it added only the typing effect and skipped the wave. After I added a rule to include shapes and motion exactly as the customer names them, both went in.

I tried strength with the real AI twice.

| What I asked | Strength the AI picked |
| --- | --- |
| A very subtle wave edge | Wave, soft |
| A clear shadow, and just a slight lift on hover | Shadow strong, lift soft |

Both were right, but two tries are too few to say it always picks this way.

## What I gave up and what is left

Because only names are stored, customers cannot make an effect that is not in the list. An effect cannot be given to a single element either. It applies to a whole section. Endlessly repeating motion needs a pause button with it, so I left it out this time.

Motion stays still in the editing screen. It can be seen only in the tiles and in the preview, and the screen says so.

The JS and CSS for the first screen come to 354.9KB with gzip. That was measured on a local build, and our limit is 400KB. I did not add a new animation library.

The automated tests ran only in Chromium, and I have not checked Safari or Firefox. Light gray text over a strong pattern may be hard to read, so the slot has a note asking people to check it on the screen.

While building this, there was an effect that passed every test but did not show up in the editing screen. I wrote about that in [the next post](/blog/green-tests-invisible-wave/).
