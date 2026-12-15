---
title: "A chatbot that needed a PR and a redeploy to fix one answer: moving the source to a DB with three safeguards"
description: "A migration record of moving a chatbot's answer source from repository files to the server's SQLite. Saving in the admin screen now takes effect right away, and I covered what that costs (C…"
translatedFrom: 2026-12-04
source: obsidian
---

When an admin linked an inquiry to an answer, it did not take effect right away. It sat in a "pending" list, became a GitHub PR, went through CI, waited for someone to merge it, and then the widget had to be rebuilt and deployed before visitors saw it. The person editing answers might not be a developer, yet adding one keyword dragged along the whole development process.

> **Summary**
> Problem: The answer source was repository files, so a single admin save had to go through a PR, a merge, and a redeploy.
> Fix: I moved the source to the server's SQLite and replaced the three things the file approach gave for free with backups plus a daily export commit, checks on save, and fallback data in the widget.
> Result: I moved it in 6 steps across five PRs and confirmed the content response and revalidation (304) in production. The first export commit was still unconfirmed as of 2026-12-04, when I wrote this.

## What the file approach gave for free

At first I kept files as the source on purpose. Answer documents are Markdown under `knowledge/`, and prices and buttons are JSON under `data/`. That way CI runs the content checks and test questions on every change, git history is the change log, and `git revert` is the undo. The widget bundles the data, so it kept answering even if the server was down.

Moving to a DB loses all four. So before moving, I wrote the risks in a table and decided not to proceed without a safeguard for each.

| What is lost | Resulting risk | Replacement |
| --- | --- | --- |
| A copy in the repository | Losing the server disk loses the answers too | Daily export commit, DB snapshots |
| CI checks | A bad save goes straight to visitors | Server checks and test questions on save |
| git history and revert | No record of who changed what | Revision table and revert |
| Bundled data | If the server dies, the widget cannot answer | Saved copy in the browser, then the bundle |

## The repository copy is kept by one commit a day

There were three options for keeping the repository files: use them only as a one-time seed, have the server export the DB to files and commit them daily, or let an admin press an export button. I picked the daily commit. That keeps the fallback data in the bundle and the git history current, which lowers the risk of the widget showing old prices when the server is down.

Someone also suggested pushing the whole DB file to GitHub. But the DB also holds logs of questions visitors typed, and once pushed they are hard to remove from git history. So answers are kept by the export commit, and everything else, logs included, is kept only by 7 nightly snapshots on the same volume. If the whole server disk is lost, we accepted losing the logs.

One thing came up while building the export. If an admin creates a new document and deletes it the same day, the export would ask GitHub to delete a file that is not in the repository. That commit fails, and the next day it sends the same batch again, so it could fail every day. So documents whose current content equals what is in the repository are left out (example).

```ts
// Example: skip documents whose current content equals what is in the repository
const repoVersion = new Map<string, string | null>(); // the first change's before for each document in this batch = repository content
for (const change of changes)
  if (!repoVersion.has(change.path)) repoVersion.set(change.path, change.before);
const toCommit = new Map(
  [...repoVersion]
    .map(([path, before]) => [path, before, currentDocs.get(path) ?? null] as const)
    .filter(([, before, now]) => before !== now) // created then deleted, edited then reverted: not sent
    .map(([path, , now]) => [path, now]),
);
```

## The checks CI used to run now run on the server at save time

When a save request comes in, the server runs the same content checks as the widget (unknown buttons, prices in the body, duplicates) on the full data with the changed document in place. At first that was all it did, but while wrapping up I saw a gap. CI also runs 94 test questions and the server did not, so an admin could add one broad keyword that steals the answer of another question and the save would go through. Once that change was committed overnight, CI on main would break.

So the save now runs the test questions too. Adding the keyword "견적" (quote) is rejected with the reason "시험 질문 '…'의 답이 …에서 …(으)로 바뀝니다" (the answer to test question '…' changes from … to …).

```ts
// Example: once the format checks pass, run the test questions too
function validateSave(content: Content): string[] {
  const problems = checkFormat(content);
  return problems.length ? problems : checkTestQuestions(content);
}
```

The revision table keeps one row per document with the text before and after the change, and rows are never deleted. A revert is also a new row. Save requests send the data version from when the screen was opened, and if another admin saved in between, the server rejects it with 409 instead of overwriting.

## The widget does not trust the server first

Once the widget gets its data from the server, the original rule that matching happens in the browser becomes tied to server outages. So the first render does not wait; it draws with the data it has, and the first time the window opens it fetches server data once and swaps it in (example).

```ts
// Example: draw the first screen with the data at hand, then swap in server data once when the window first opens
const widget = render(readSavedCopy() ?? bundledData); // saved copy in the browser, otherwise the bundle
let fetched = false;
widget.onFirstOpen(() => {
  if (fetched) return;
  fetched = true;
  // keep answering with the current data while fetching
  void fetchServerData().then((next) => { if (next) widget.setData(next); });
});
```

The widget checks the received data again, and only uses and saves data that passes. Even if the server sends bad data, the last good data stays.

```mermaid
flowchart LR
  A[Admin save] --> B{Server checks and test questions}
  B -- pass --> C[(SQLite)]
  C --> D[Content API]
  D --> E{Widget checks}
  E -- pass --> F[Saved copy in browser]
  E -- fail --> G[Saved copy or bundle]
  C -- every night --> H[Repository commit]
  H --> I[Bundle in the next build]
```

## One PR per step, and how I verified it

Instead of moving everything at once, I split it into the decision record, backups, content tables and reads, instant admin save with export, the widget, and the test question check, and merged them as five PRs. Deploying the instant admin save alone would have left no copy of the answers outside the server, so I put it in the same PR as the export.

Browser tests confirm the fallback order: with server data the widget answers from it, a page opened after the server is blocked answers from the saved copy, with no saved copy it answers from the bundle, and server data that fails the checks is neither used nor saved.

Before the production deploy I ran a read-only count of changes in the old "pending" table that had not become PRs yet. It was 0, so there was nothing to move. After the deploy I called the content API from outside.

| Check | Result |
| --- | --- |
| Content response | 200, 64 documents, version 1 |
| Same ETag again | 304 (also 304 with the weak ETag `W/"v1"` the CDN produces when compressing) |
| Disallowed origin | No CORS allow header |
| Widget bundle size | 103,558B → 104,587B (local build) |

The content API body is about 71KB, about 20KB gzipped (measured locally). So each page fetches it only once, the first time the window opens, and on the next page the browser only asks with the ETag whether it changed.

## The way back

A single bad save is reverted from the revision list in the admin screen. If the DB breaks, stop the container, copy that night's snapshot into the DB's place, and start it again. I actually ran this procedure locally: the server started on the restored DB, and reading old records and writing new ones both worked. The old "pending" table was kept, not dropped.

Some things are not confirmed yet. The first export commit runs the night after the deploy, so this post is a record written on 2026-12-04, before seeing that result. The token was only checked for reads, and that commit is the first check of writes. The server commits directly to the main branch, so if a protection rule such as required reviews is added to that branch later, the export will be blocked. At that point it has to switch to a PR-based export.
