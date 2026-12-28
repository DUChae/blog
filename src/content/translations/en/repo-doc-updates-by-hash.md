---
title: "Deploying didn't bring 15 edited answers to production, so I replace them only when the old text's hash matches"
description: "The production DB owns the chatbot's answers, so editing an existing document in the repository did not change it on deploy. I shipped the hash of each original text along with the edit, so…"
translatedFrom: 2026-12-28
source: obsidian
---

I added 36 answers from a colleague to the chatbot's content. That meant 14 new documents and 15 edits to existing ones. The tests passed and the change was merged, but deploying it as it was would have added only the new documents. The 15 edited ones would have kept their old text in production.

> **Three-line summary**
> Problem: the production DB owns the answer documents, so edits to existing documents in the repository were not applied on deploy.
> Fix: I ship a list with the SHA-256 of each original text, and the server replaces a document only if production still has that original.
> Result: after the deploy, I compared the public production content with the repository and all 121 documents matched.

## There was a rule not to touch existing documents

When someone edits an answer in this chatbot's admin screen, visitors see it right away. So at startup the server does not overwrite production text with repository text. If it did, one deploy would erase what an admin had edited.

In part 15, I made the repository the owner of four files that admins cannot edit. I left the answer documents owned by the DB. That rule fits normal days, but when a developer edits several existing documents, as here, a deploy did not carry them to production.

| Changed in the repository | On deploy |
| --- | --- |
| New document | Added to the production DB |
| Files such as prices and menu categories | Set to the repository's values |
| Edit to an existing document | Left as it was |

At first I said the 15 documents could be saved one by one in the admin screen. Then I was asked, "Can't you update them for me?" and looked for another way.

## First I checked whether overwriting was safe

I fetched the public content API in production and compared it with the previous commit in the repository. All 15 documents matched their pre-edit text character for character. No admin had edited them in the meantime, so overwriting them at that point would lose nothing.

That check is only true at the moment of comparison. Someone could edit a document in the admin screen before the deploy, so the server had to make the same check at the moment it applied the change.

| Option | Catch |
| --- | --- |
| Save each one in the admin screen | 15 repetitions, with room for copying mistakes |
| Overwrite everything with repository text | Text edited by admins is lost |
| Remember the last imported text in the DB and compare automatically | Rolling back to an older version could roll the text back too |
| Ship the hash of the original text | The list must be updated along with each edit |

The third option is the most convenient because there is no list to write. But if the server is rolled back to an older version, the old text in the old image can also be read as "the repository changed." With the fourth, a person writes down which documents to change, so only the intended ones change. I built the fourth.

## Replace once, and only if the original is untouched

The deploy carries only the document path and the hash of the text before the edit. At startup, the server goes through the list and decides as follows.

```mermaid
flowchart TD
  A[A document on the list] --> B{Does the history show<br/>the new text was imported?}
  B -- Yes --> K[Leave it]
  B -- No --> C{Does the production text's hash<br/>match the list?}
  C -- No --> K
  C -- Yes --> D[Replace with the repository's new text<br/>and record it in the history]
```

This is example code that generalizes the same structure.

```ts
// Example: updates is { document path: SHA-256 of the text before the edit }
for (const [path, oldHash] of Object.entries(updates)) {
  const next = repo.get(path);
  const current = db.get(path);
  if (next === undefined || current === undefined) continue;
  if (history.some((h) => h.path === path && h.after === next)) continue;
  if (sha256(current) === oldHash) changes.set(path, next);
}
saveAll(changes, "repo"); // saves and records history only if the full check passes
```

The line that looks at the history is there because of reverts. If an admin sees the new text and reverts to the old one, the hash matches again. Without this line, the reverted text would change again every time the server restarted.

The replacement also appears in the admin's change history. If the new text is not right, a single document can be picked and reverted.

## I rehearsed the deploy on a copy of production content

Before deploying, I loaded the public production content into an in-memory DB and ran the new server code against it. These are the results of that local rehearsal.

| Situation checked | Result |
| --- | --- |
| First start | 0 documents differ from the repository, 29 history rows (14 new, 15 edited) |
| Second start | Still 29 history rows |
| Revert one document and start again | The reverted text stays |
| Start with one document already edited by an admin | The admin's text stays |

After the real deploy, I fetched the public production content again and compared it. The 107 documents had become 121, and all of them matched the repository.

What I gave up is automation. If someone edits an existing document in the repository without adding its hash, it still does not reach production, as before. The server also does not report documents it skipped because an admin edited them first, so a person still has to compare the public content with the repository after a deploy.
