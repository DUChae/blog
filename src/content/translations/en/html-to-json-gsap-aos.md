---
title: "Where does the motion go when you turn HTML with GSAP and AOS into section JSON?"
description: "While adding an input on the main screen that turns finished HTML into editor section JSON, I decided how to handle motion the JSON cannot hold. I also fixed the code tab losing edits and a…"
translatedFrom: 2026-12-22
source: obsidian
---

"Add a feature on the main screen that turns HTML into JSON." A question came right after that request. "If the HTML has GSAP or AOS in it, how will you turn that into JSON? Does the JSON even support that?" I had to answer that question before building anything.

> **Summary**
> Problem: Section JSON has room for only one entrance effect and one hover effect per section. GSAP timelines and per-element AOS effects cannot be carried over as they are.
> Fix: Before calling the AI, code finds the motion first. AOS becomes one section effect that the AI is told to use, and anything that cannot be carried over is shown on screen as dropped.
> Result: You can now paste HTML on the main screen and get JSON. I have not yet run a real AI conversion, though.

## Conversion existed, but not everywhere

A feature that turns an HTML block into JSON already existed. It is "Convert to JSON" under "More" on a block library card. But only block admins see that button, and it only converts blocks saved in the library. A staff member holding a piece of HTML had nowhere to go.

Two more things came up the same day. One was the code tab on the edit screen. You could edit text in its editor, but the edits were not saved anywhere. The other was HTML-format blocks in the block library. JSON blocks have a button up front that copies code ready to paste into the old editor, but HTML block cards had no copy button at all.

## What I built

### From HTML code to section JSON

I did not add another start mode. In part 25 I folded two of the six start modes and left four open, and "Create editor JSON" is one of those four. So I added an input type choice inside it. Next to the existing "From a screenshot and description" there is now "From HTML code".

The conversion uses the same instruction as "Convert to JSON" in the block library. Keep the text as written, reuse the photo URLs, and do not create new photos. The point is that the same HTML is converted by the same rules wherever it is converted.

The answer to the question was in the section schema. Only two values relate to motion.

| What the JSON can hold | Values |
|---|---|
| Section entrance effect `style.base.effect` | none, fade, fade-up, from-left, from-right, zoom, stagger |
| Hover effect `style.base.hover` | none, lift |

There is no room for per-element effects, durations, delays, timelines, scroll-driven motion, or `<script>`. So I split the source's motion three ways.

| Source | Handling |
|---|---|
| AOS entrance effects (`data-aos`) | Become one section effect. Several delay values are treated as `stagger`, items appearing in turn |
| Decorative motion | Dropped, and the rest is converted |
| Motion that is the core of the design (scroll scene changes, count-up numbers, and so on) | Not converted, with the reason shown |

The third path already existed. If a design cannot be built as a section, the AI returns `codeReason: "motion"` with a one-sentence reason and stops. The catch is that if the AI picks among all three paths, the same HTML can be handled differently each time.

So I split the work. Finding what is in the HTML is done by code, and only deciding whether it is core is left to the AI. AOS effect names come from a fixed list, so code can map them straight to section effects. Here is that part (simplified).

```ts
// AOS 효과 이름 → 섹션 효과. fade-right는 왼쪽에서 오른쪽으로 들어오므로 from-left.
// (AOS effect name → section effect. fade-right enters from left to right, so from-left.)
function mapAos(name: string): SectionEffect {
  if (name.startsWith("zoom")) return "zoom";
  if (/^(fade|slide)-up/.test(name)) return "fade-up";
  if (/^(fade|slide)-right/.test(name)) return "from-left";
  if (/^(fade|slide)-left/.test(name)) return "from-right";
  return "fade";
}
```

If elements carry different AOS effects, the most used one is picked. The picked value is appended to the conversion instruction as a sentence saying "set style.base.effect to this". For GSAP, ScrollTrigger, CSS keyframes, parallax, count-up numbers and typing effects, code only looks for traces and appends "these cannot be kept and are dropped; if they are core, refuse with motion".

People see the same result. As soon as you paste HTML, the area under the input shows what gets merged and what gets dropped. Below is the screen with two AOS elements and GSAP scroll code pasted in.

<img src="/images/vault/html-to-json-motion-notice-5043d9c2.png" alt="html-to-json-motion-notice" loading="lazy" />

Some things were given up. Effects and delays that differed per element get flattened into one section effect. Trace finding is a text search, so even a comment containing the word `gsap` triggers a notice. The conversion instruction lives in two places, the server's block conversion and the screen side, so changing only one of them can make the two results drift apart.

### Saving edits in the code tab

The code tab lost edits because of one line. The edit screen passed the code tab a function that did nothing in the slot meant to receive edited code.

```diff
 <CodeTab
   code={previewCode}
-  setCode={() => {}}
+  canSave={appState === AppState.CODE_READY}
   settings={settings}
 />
```

I did not save on every keystroke, because that would stack one version per character. Instead, when there are edits, "Save edited code" and "Revert" buttons appear. Saving creates a "manual edit" version through the same path as editing text directly in the preview, and it is also recorded in the server's work log. I pulled that path into one function so both places use it.

While a generation is running, the save button is off. Saving while the code keeps changing would leave it unclear which code was saved. The cost is that you cannot keep edits right away during generation.

### A copy button on HTML blocks too

The first button on HTML block cards in the block library now matches the copy button on JSON blocks. HTML blocks are created and stored by the server in the in-house web builder's block format from the start, so the stored code can be copied as is. Both formats now have a button with the same name in the same spot, and "Open in editor" became a small button next to it.

## What I checked and what I still don't know

Motion detection has five unit tests. They check that HTML without motion gets no notice, that the most used AOS effect is picked, that several delay values become stagger, that GSAP traces reach both the notice and the instruction, and that the conversion instruction wraps the HTML. I merged after frontend lint, type checks, the full test suite and the server tests passed, and I confirmed the deploy by finding the new text in the deployed frontend bundle. The screenshot above was taken locally with a fake login response.

I have not run a real AI conversion yet. I do not know whether the AI really refuses with motion when GSAP is the core, or whether it moves AOS effects over as instructed. I also did not type into the code tab and save it in a browser. Slider scripts also show up in the "dropped" notice, but in practice they often become the slider part, so the wording may scare people more than it should.
