---
title: "One word, existing, was carrying two meanings"
description: "While adding a mode that edits existing docs directly, I found mode === \"existing\" comparisons scattered through the code, and they didn't all mean the same thing. This post covers splitting that word into two functions, codeFirst and keepsTeamDocs, and the claim checker I built alongside it that isn't wired in yet."
translatedFrom: 2026-11-28T23:57:52.782Z
---

When I looked at the code to add a "mode that edits existing docs directly", I found `mode === "existing"` comparisons scattered in several places. But those comparisons didn't all mean the same thing.

> Problem: `existing` meant both "read the code first" and "don't change team docs" at once.
> Fix: I split the two meanings into `codeFirst` and `keepsTeamDocs` functions, and the new `maintain` mode follows only the first.
> Result: UI branching now goes only through these two functions, and the claim-checking module I built alongside isn't wired in yet.

## Two meanings mixed together

When I built onboarding mode (post 3), having existing code and being someone else's team repository always came together. So I used a single `existing` for both.

But there's the case where it's my own project and code already exists. The code needs to be read first, but the docs can be edited directly in the project folder. `existing` couldn't express that case.

## Splitting it into two functions

I went through the comparisons one by one and decided which meaning each had. The result is a single file (excerpt).

```ts
/** A project that already has code: decisions are optional and filled in by reading the repository */
export const codeFirst = (mode: Mode) => mode !== "new";

/** Don't change team docs; keep my docs separately (onboarding) */
export const keepsTeamDocs = (mode: Mode) => mode === "existing";
```

With that split, `maintain` went in without a separate branch. It follows code-first like `existing`, but not team-doc preservation. The commit touched 14 files but added only 101 lines.

## That same night, I built a claim checker

To edit existing docs, you first need to know whether the current docs are right. So that same night I had an unattended job build a few server modules. One of them is claim checking.

Claim checking verifies, without AI, that the paths, commands, links, anchors, and versions written in docs match the repository. It doesn't run commands; it only checks that they exist.

## Run on this repository, it was full of false positives

I ran the checker on this repository's own docs. According to the notes left in the plan, there were a lot of false positives. Lots of path-like text was flagged as "missing file".

So I tightened the verdicts.

- A file written by name only, like `decisions.json`, is left as "not checked" even if it can't be found.
- A path is treated as "missing" only when its first folder actually exists and isn't a skipped folder like `.git` or `node_modules`.

After changing the rules, the only "missing" items left in this repository were paths to screen files deleted before the redesign (post 5) and future files written in the plan. The first were genuinely stale paths, and the second were files I hadn't built yet.

## Results and what's left

The mode split is in use right away. UI mode branching goes only through the two functions, and `maintain` mode can be selected in the current UI.

The claim-checking, link, and preservation-check modules have tests, but they aren't wired into the UI or the generation flow yet. So for now `maintain` mode only follows the instruction to "edit while preserving existing content" and doesn't use any results checking whether the docs are correct. Once that's wired in, I'll write about it separately.

---

*This post was originally published on Velog on 2026-11-25. Original (Korean): [existing이라는 단어 하나에 뜻이 두 개 들어 있었어요](https://velog.io/@du-log/existing이라는-단어-하나에-뜻이-두-개-들어-있었어요)*
