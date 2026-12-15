---
title: "I fixed it in the repo and deployed, but the live chatbot kept the old data: four files I missed when moving the source to a database"
description: "After I moved the answer source into a database, nothing I changed in the repository reached production once an admin had saved even once. That included four files the admin screen cannot e…"
translatedFrom: 2026-12-15
source: obsidian
---

I added new documents, regenerated the related-questions list and deployed, but the related-questions list on the live server was still missing 23 documents. The day before, a work report had listed "the related-questions list does not reach the production DB" as a remaining risk. Now it was confirmed.

> Problem. Once an admin had saved even once, data changed in the repository never reached production, and that included four files the admin screen cannot edit.
> Fix. I made the repository the source of truth for those four files, and the server now syncs them from the repository at startup after a validation check.
> Result. After the deploy, the four files in the live public data matched the repository, and related questions for the 23 missing documents came in.

## The live data differed from the repository

In part 7, I moved the source of the answers from repository files to a server database. An admin edit goes live right away, and every night the changed documents are committed back to the repository.

During a UX review, I compared the live server's public content API response with the `data/` files in the repository. Pricing and contact info matched. But the menu category file was missing a description field that the repository has, and the related-questions file was missing entries for 23 documents. The widget fills related questions by text overlap for any document that is not in the list, so the "ask next" suggestions under those 23 documents were not the ones picked with embeddings.

## At startup, only new documents and new buttons were added

These were the rules for loading data when the server starts.

| State | What happens at startup |
| --- | --- |
| No admin has ever saved | Refill the DB entirely from the repository files |
| An admin has saved at least once | Add only new documents and new link buttons from the repository |

After the first save, the DB is the source of truth, so old documents from the repository must not overwrite what an admin edited. That is why existing items were left alone.

The problem was that this rule applied the same way to every file in `data/`. The only data file an admin edits on screen is the link buttons. The other four (menu categories, contact info, pricing and related questions) are read-only on the admin screen, and changing them means editing the repository file and deploying. But that deploy had no path into the production DB. The nightly export only sends what admins changed, so for these four files the DB and the repository were stuck apart.

## Files the admin cannot edit now use the repository as the source

I decided the source of truth per file. Documents and link buttons, which admins edit, live in the DB. The four files admins cannot edit live in the repository. Then the server only has to sync those four files from the repository at startup.

```ts
// Example: data the admin cannot edit has the repository as its source, so sync it on every start
const REPO_OWNED = ["categories", "contact", "prices", "related"];

// A new category may point to a new document, so call this after documents are added
function syncRepoOwned(db, repo) {
  const stale = REPO_OWNED.filter((name) => !sameJson(repo.read(name), db.read(name)));
  if (stale.length === 0) return; // if it matches the repository, the version stays the same
  const problems = checkAll({ ...db.readAll(), ...repo.pick(stale) });
  if (problems.length > 0) {
    console.warn("repo data not applied:", stale, problems);
    return; // replace nothing and keep the current data
  }
  db.transaction(() => {
    for (const name of stale) db.write(name, repo.read(name));
    db.bumpVersion(); // so the widget picks up the new data
  });
}
```

Ordering and failure handling follow the existing rules. The sync runs after new documents are added, because a new category can point to a document that just came in. Before replacing anything, the full content check runs, and if it fails nothing is replaced: the current data is kept and only a warning is logged. If the files already match the repository, nothing happens and the version stays the same.

I did not record this in the change history. The history is used to undo admin actions and to export them to the repository at night, and neither applies to these four files. Instead, the public content version is bumped so the widget picks up the new data.

One more fix went into the same PR. Saving a single document threw away all the document vectors used for AI answers, and the next question rebuilt them from scratch. Now the vectors are remembered by document text, and only changed text is sent for embedding again. Vectors for deleted documents stay until the server restarts, and that limit is noted in a code comment.

## What I checked in production, and what is left

The unit test starts with a DB where an admin has already saved once. It changes the pricing file in the repository, recreates the server, and checks that pricing switches to the repository value without adding to the history. It then breaks the pricing file into an empty object and checks that the current value is kept and one warning is logged. After the deploy, I fetched the live public content API again and compared the four files with the repository files, and all of them matched. The public content version went up by one, from 132 to 133.

There is a trade-off. The repository files are now the truth for these four, so if someone edits them directly in the production DB, the change disappears the next time the server starts. That is fine while the admin screen cannot edit them, but if pricing becomes editable on screen later, that file has to move to the DB side.

I also fixed the procedure for restoring the DB from a backup. The answer documents in a backup are old, so starting the server as is could let the nightly export overwrite newer documents in the repository with old ones. On restore, the answer history is now cleared so the server refills from the repository data. I have only tried this procedure on a local DB, not in the production container. The warning for a failed check also shows up only in the server log, so whoever deploys can miss it without looking at the log.
