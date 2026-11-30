---
title: "I commented out an import, and the whole script died"
description: "The post-processing adapter has a step that blocks import and export statements in model-generated scripts, because code injected into the builder page runs as a plain script, not a module. That step was commenting out only the first line of multi-line imports. I reproduced it by pulling the same regex out on its own, then rewrote it to work on whole statements."
translatedFrom: 2026-11-28T11:08:10.574Z
---

The post-processing adapter I introduced in part 7 has a step that blocks `import` and `export` statements in scripts the model generates. Code injected into the builder page runs as a plain script, not a module, so any leftover module syntax causes a syntax error.

That step was removing only the first line of multi-line `import`s. I noticed it while reviewing the code, then pulled the same regex out on its own and reproduced it directly.

## The regex only matched `import `

The original code looked like this.

```python
re.sub(
    r"^\s*import\s+[\s\S]*?;?",
    lambda m: f"// [제거됨: import 사용 금지] {m.group(0)}",
    script,
    flags=re.MULTILINE,
)
```

`[\s\S]*?` is a lazy repetition that matches as little as possible, and the trailing `;?` is optional. So the regex finishes without matching anything more, and the only matched part is the `import ` prefix at the start of the line.

For a one-line `import x from 'y';`, that was fine, because the `//` comment runs to the end of the line. Once the name list spans multiple lines, it's a different story.

```javascript
// [제거됨: import 사용 금지] import {
  a,
  b
} from 'x';
console.log(a + b);
```

Only the first line becomes a comment, and `a,`, `b`, and `} from 'x';` stay as code. Feeding this result into `node --check` gave `SyntaxError: Unexpected token '}'`.

The adapter first wraps the script in an immediately invoked function and then runs this step. A syntax error happens at parse time, so none of the script runs, including the component registration code in the same script.

I didn't confirm whether the model ever actually produced a multi-line `import`. What I confirmed is that the code path allowed it.

## export broke more quietly

The `export` side used the same shape of regex. A multi-line `export function f() {` broke the same way as `import` and threw a `SyntaxError`.

A one-line `export const x = 1;` was actually harder to spot. The whole line becomes a comment, so there's no syntax error, but the declaration of `x` disappears. Using `x` later throws `ReferenceError: x is not defined`.

A syntax error shows up right at load time, but a missing-name error only appears the moment that variable is used. The same regex produced both.

## Rewriting it per statement

For `import`, I changed the regex to match the entire statement. However many lines the name list spans, it treats everything through the quoted module name as one statement and prefixes each line with `//`.

```python
r"""^[ \t]*import\s+(?:[^'";()]+?\bfrom\s*)?(['"])[^'"\n]*\1[ \t]*;?"""
```

The same regex also handles forms with no imported names, like `import 'x'`. Dynamic `import('x')` and `import.meta` are deliberately left alone, and I confirmed they actually stay as they are.

`export` is hard to handle with a regex, so I added a small scanner that finds the end of a statement. For a declaration, it strips only the `export` keyword (`export const x = 1;` becomes `const x = 1;`). For non-declarations, `export default expr`, `export { a, b }`, and `export * from 'x'`, it comments out the whole statement.

The scanner tracks brackets, quotes, template strings, and comments to find the end of a statement, and treats a line break as the end unless the expression looks like it continues. It mimics automatic semicolon insertion. It can't tell quotes inside regex literals apart, and it deliberately ignores `export` that isn't at the start of a line.

Scripts that aren't JavaScript, like JSON-LD or `text/template`, are exempt from these rules entirely. The old code ran the same regex on every script block regardless of type.

## I hadn't checked the regex output by eye

Regex output looks right when you eyeball it. The first line has a comment on it, so it looks handled, and the bug only shows when you feed it multi-line input.

So I fed the adapter's output into a parser. Scripts run through it with six forms, multi-line `import`, `export const`, multi-line `export function`, `export default`, `export { a, b }`, and `export * from`, all passed `node --check`.

The tests parameterize nineteen `export` forms, and if node is installed, they check the same forms once more with `node --check`. In environments without node, only that check is skipped.

A regex with an optional element after a lazy repetition matches without capturing anything more. Code checked only against one-line input would have passed, and switching the input to multiple lines was the first clue.

In the same review, I also split up some large frontend components. The next post covers how I protected that work with no UI tests in place.

---

*This post was originally published on Velog on 2026-11-06. Original (Korean): [import를 주석 처리했는데 스크립트가 통째로 죽었습니다](https://velog.io/@du-log/import를-주석-처리했는데-스크립트가-통째로-죽었습니다)*
