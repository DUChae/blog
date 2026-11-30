---
title: "I built a checker that validates AI-written docs without AI, and the checker was wrong"
description: "When an AI writes ten docs at once, they can contradict each other, like one using pnpm while another says npm run. I built a regex-based checker to catch that, then it flagged a perfectly fine line. This post covers the checks, the false positive, and how I filtered it by context and added a way to ignore warnings."
translatedFrom: 2026-11-28T19:36:38.310Z
---

When you have an AI write ten docs at once, the docs can contradict each other. One uses pnpm while another says `npm run`. So I built a checker, and then the checker raised a warning on a perfectly fine line.

> Problem: generated docs could disagree with each other on stack, commands, feature IDs, and environment variables.
> Fix: I built a regex-based checker and filtered out the rules that produced false positives by looking at context.
> Result: I added a rule that skips the false-positive lines and a way to ignore warnings, and both are covered by tests.

## Checking one doc at a time

The first thing I built checks one doc at a time (`validate.ts`). It doesn't call an AI; it only looks at the text.

- Unfilled `{{ }}` placeholders and leftover template guidance comments
- Links to docs that don't exist
- AGENTS.md over 100 lines, CLAUDE.md over 30 lines
- Whether the first line of CLAUDE.md is `@AGENTS.md`
- Strings that look like secrets (private key and API key formats)

Files flagged for secrets are unchecked by default in the save list. The point is that if a key slips into a doc by mistake, it doesn't get saved as is.

## Checking the whole doc set

The next day I added a check that compares docs against each other (`consistency.ts`). It looks for whether other docs use feature IDs (`FR-`) that aren't in requirements.md, or point to sections that don't exist, like `architecture.md §13`.

It also catches tool mismatches. If architecture.md picks Vitest and another doc mentions Jest, that's a warning. But it shouldn't flag comparison sentences like "we use Vitest instead of Jest", so lines containing words like "대신" (instead of), "쓰지 않" (don't use), or "비교" (compare) are skipped.

## A naming-convention note got caught as an environment variable

The environment variable check looks for variables in other docs that aren't in the deployment.md list. It worked by pulling backtick-wrapped uppercase names from lines that contain the phrase "환경 변수" (environment variable).

But docs also have lines that explain naming conventions, for example "environment variables are named in `UPPER_SNAKE_CASE`". The checker read `UPPER_SNAKE_CASE` as a variable and warned that it was "a variable not in deployment.md".

The cause was simple. It didn't distinguish lines that explain a naming convention from lines that list actual variables. The fix looks like this (simplified).

```diff
+/** A line that explains a naming convention */
+const NAMING_RULE = /\b[A-Za-z]+_CASE\b|camelCase|PascalCase|snake_case|이름\s*규칙/i;
+
-if (/환경\s*변수/.test(line)) env.push(...backtickNames(line));
+// Examples in a line that explains a naming convention are not an actual variable list.
+if (/환경\s*변수/.test(line) && !NAMING_RULE.test(line)) env.push(...backtickNames(line));
```

## Rules can't block every false positive

A regex checker can't know the full context. So in the same commit I added an "Ignore" button to every warning. Ignored warnings are saved per project by path and message, and you can hide them and bring them back.

After that I added the opposite direction too. Click "Fix with AI" on a warning, and the AI either proposes a fix or answers that it's a false positive. A proposed fix is applied only when the text to change appears in exactly one place.

## What I gained and what I gave up

The gain is a check that runs instantly without AI. It shows up as soon as you open a draft, and it costs neither money nor time. The rule that fixed the false positive and the ignore feature each have tests.

What I gave up is accuracy. A regex only guesses from words that "this line is a comparison". That's why, apart from secrets, most checks don't block saving and only show warnings.

But this checker had one gap. It wasn't the AI breaking the rules; it was the templates themselves. I'll cover that in post 8, the last one.

---

*This post was originally published on Velog on 2026-11-25. Original (Korean): [AI가 쓴 문서를 AI 없이 검사하는 검사기를 만들었더니, 검사기가 틀렸어요](https://velog.io/@du-log/ai가-쓴-문서를-ai-없이-검사하는-검사기를-만들었더니-검사기가-틀렸어요)*
