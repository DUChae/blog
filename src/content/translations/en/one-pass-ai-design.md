---
title: "The AI's designs were weak, so I tried a bigger model. The layout stayed exactly the same"
description: "I asked for a cyberpunk look across the whole site and got a purple theme. A bigger model kept the same layout, but giving that same model the whole page at once changed it. Here are the ti…"
translatedFrom: 2026-12-31
source: obsidian
---

I asked the AI in our editor to "make the whole site feel cyberpunk." What came back was a purple page with the same layout.

> **Summary**
> Problem: Requests to change the whole mood produced pages where only the colors changed.
> Decision: Instead of splitting the work section by section, the AI now sees and designs the whole page at once.
> Result: With the same model, layout and color both changed. In exchange, one request went from about 16 seconds to about 55 seconds (three requests, one run each).

## Splitting the work left nobody looking at the whole page

This editor stores pages as JSON, not HTML. Sections, rows, headings, and photos are all data with a fixed shape. That structure is easy for an AI to work with, and the results were still weak.

The cause was the order in which I gave out the work. When a request comes in, a small model splits it into tasks, such as "change the theme," "edit the first section," and "edit the third section." Then the AI is called separately for each section.

That works for requests like "add a testimonials section." But when the job is to change the mood, no AI ever saw the whole page. The one editing the first section did not know what the next section looked like.

## Measuring the model and the method separately

There were two options: switch to a better model, or change how the work is handed over. I left the editor code alone, built a separate test version, and ran three requests from different business types once each.

The new method sends every section on the page and the available layouts at once, and gets colors, fonts, and layout back in one answer.

| Method | Model | Time per request | Cost per request |
| --- | --- | --- | --- |
| Split into tasks | Small | about 8 s | $0.0017 |
| Split into tasks | Medium | about 16 s | $0.022 |
| All at once | Medium | about 55 s | $0.034 |
| All at once | Large | about 50 s | $0.058 |

From smallest to largest, the models are gpt-6-luna, gpt-6.1-terra, and gpt-6.2-sol. There were only a few requests, so read the times and costs as rough figures.

From left to right, the image below shows the original, the split result, and the all-at-once result. The middle and right ones use the same medium model.

<img src="/images/vault/ai-design-same-model-compare-cf7c67be.jpg" alt="ai-design-same-model-compare" loading="lazy" />

In the middle one the colors and fonts changed, but the section layouts match the original. In the right one the photos are wider and the cards differ in size. I did not measure the large model with split tasks.

So I decided to use the all-at-once method only for requests that change the mood. Small requests, such as one color, a text size, or a new section, still use the faster and cheaper method.

```mermaid
flowchart LR
  A[Request] --> B[Is it a small task or a mood change]
  B -->|Small task| C[Edit each section separately]
  B -->|Mood change| D[Design the whole page at once]
  C --> E[Checks]
  D --> E
  E --> F[Review in the result window and apply]
```

## The AI picks names, and we own the code

I also wanted neon glow and scroll motion. One way was to let the AI write CSS and JavaScript itself, and I did not choose it. We would have to check code running on customer sites every single time.

Instead, the effects are built in advance and the AI only picks their names. This is a simplified shape.

```json
{
  "look": {
    "photo": "duotone",
    "background": "grid",
    "accent": "neon",
    "ticker": "outline"
  }
}
```

An unknown name is rejected. Customers can remove all the effects at once in the site settings. If a visitor has reduced motion turned on, nothing moves.

I looked at GSAP too and left it out. Its license has a clause restricting tools that make animations without code, and it was not clear whether a website builder falls under it.

<img src="/images/vault/ai-design-final-835446d6.jpg" alt="A page with a grid and purple photo on a black background, cyan headings with a neon glow, and a band of outlined text running below the first section" loading="lazy" />

This is the same request after the AI could also pick effect names. Section widths and side margins are set by code, not by the AI. At first the AI chose a different width for each section, and the left edges did not line up.

## Code protects what must not disappear

When you hand over everything at once, the AI might drop a phone number or a contact form. So the answer is compared with the original. If the customer's text, uploaded photos, links, or forms are missing or changed, the AI is asked once more with the reason attached. If that fails too, nothing is applied and the customer is told it failed.

In the comparison, all six answers from the new method passed this check the first time. But the check cannot tell whether a page is readable. Dark text landed on a dark photo, and some icons looked like empty squares because they matched their background. I looked at the actual screens and turned these into rules one by one.

## It still came out purple after deployment

After it went into the editor, the same request gave me a purple page again. Both times the cause was not the design. The request never reached the new method.

The first cause was configuration. Turning on the new method needed server settings in two places, and one was missing. It fell back to the old method without an error, which made it hard to notice. So I removed the on/off setting.

The second was the step that splits requests. When a request combined two things, like "make it cyberpunk and set it up as a dev blog," it was split into small tasks. Now, if a request includes a mood change and the answer splits it up, the AI has to answer again.

What I gained is a result where the layout changes too. What I gave up is time and cost. It takes close to a minute, and it costs tens of times more than splitting tasks with the small model. I have not yet checked how much results vary when the same request is repeated, or whether the motion stutters on real phones. I set the direction and the scope, and an AI coding agent did the comparison runs and the implementation.
