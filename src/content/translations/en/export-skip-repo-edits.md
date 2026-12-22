---
title: "Answers saved in the admin screen could revert a developer's doc edit at dawn: checking against the repo right before the commit"
description: "Every dawn the server commits the admin screen's answer changes to the repo, and if a developer had edited the same doc in the meantime, that edit could be overwritten without warning. I wr…"
translatedFrom: 2026-12-22
source: obsidian
---

While rereading the repository export code during a full review, one assumption caught my eye: "the previous content of the first change in this batch is what the repo has." That holds if only the admin screen edits docs. But developers can edit the same docs in the repo too.

> **Summary in 3 lines**
> Problem: If a developer edited a doc in the repo and an admin also edited it, the dawn export could overwrite the developer's edit without warning. There is no record of it happening; it was possible in the code path.
> Fix: Right before committing, read the file content at the same base commit, and if it differs from what the server knew, do not upload that doc and show it in the admin screen.
> Result: Reproduced with a test and confirmed it is now blocked. One file, the button list, cannot be compared byte for byte, so it is left out of this check.

## The server no longer imports edits from the repo

In part 7, I moved the source of answers from repo files into the server's DB. Until an admin saves for the first time, the server re-imports all repo files on every start. After an admin saves even once, the DB is the source, so the server only adds new docs from the repo and does not import changes to existing docs.

Instead, every dawn at 3:30 the server commits the docs the admin changed to the repo, to keep a copy outside the server and to build git history. The problem is when a developer edited the same doc in the repo in between.

```mermaid
sequenceDiagram
  participant Dev as Developer
  participant Repo as Repo main
  participant DB as Server DB
  participant Admin as Admin
  Dev->>Repo: Merge edit to doc A
  Note over DB: Change to doc A is not imported
  Admin->>DB: Save edit to doc A (previous = old A)
  DB->>Repo: Dawn commit overwrites with admin's A
  Note over Repo: Developer's edit is gone
```

The developer's commit stays in git history, so it could be recovered. But with no warning, nobody might notice until someone looked again.

## The export never looked at the repo

For each doc, the export code treated "the previous content of the first changed record in this batch" as the repo content, and uploaded the doc if the current DB content differed. It never read the actual file in the repo. That assumption was enough to skip cases where the result was the same, such as a doc created and then deleted.

I reproduced it with a test. I made the fake GitHub hold the branch's file contents, changed that file to "the developer's edit" after the first export, then ran an admin save and the export again. With the code before the fix, the admin's content went into the tree as is.

## Read and compare at the same base commit

I made the commit function take a list of "what the branch should contain." It first fixes the commit at the tip of the branch, then reads and compares file contents at that same commit. If a file differs, it is removed from the tree and added to the skipped list. Below is a generalized example with the same structure as the real code.

```diff
 // Example: a function that uploads several files as one commit via the GitHub Git Data API
 const baseSha = await getBranchHead(branch);
+const skipped = [];
+for (const [path, want] of expected) {
+  const now = await readFileAt(path, baseSha); // null if missing
+  if (now !== want) skipped.push(path);
+}
+const files = [...changes].filter(([p]) => !skipped.includes(p));
+if (files.length === 0) return { sha: null, skipped };
 const tree = await createTree(baseSha, files);
 const commit = await createCommit(tree, baseSha);
 await moveBranch(branch, commit, { force: false });
-return commit;
+return { sha: commit, skipped };
```

Using the same base commit for the comparison and the commit matters. If someone moves the branch after the comparison but before the commit, the final step fails because it never force-moves the branch. That day's export is then recorded as failed and retried the next day.

Skipped docs show up in the admin screen's export status as "not overwritten because the doc changed separately in the repo," with their paths. The rest are uploaded as usual. A person looks at both versions and decides which to keep.

## The button list file is left out of the comparison

At first I wanted to compare every file. But the page button list is stored differently. When the server imports new buttons from the repo, it rewrites the list as JSON and saves it. There is no guarantee that indentation and order match the repo file.

Comparing this file byte for byte could report "changed separately" even when nothing changed in the repo. Then every time an admin edited a button, the export would skip it. So this file is left out. For doc files, I confirmed in the code that the text read during import is saved unchanged.

| | Docs (Markdown) | Button list (JSON) |
|---|---|---|
| On import | Saved exactly as read | Rewritten with new entries added |
| Byte comparison | Matches | Can differ with no change |
| This check | Applied | Excluded |

## What I checked and what is left

I added two tests. One checks that the commit function leaves out only the differing files and uploads the rest, and creates no commit when everything is left out. The other runs the reproduction above and checks that the developer's content stays on the branch and the path appears in the admin screen status.

Some things are left. The button list file can still be overwritten. Skipped docs still appear in the commit message's change list, so the message and the actual change differ slightly. More fundamentally, the structure where the server stops importing existing doc changes from the repo after an admin's first save is unchanged. This fix only stops silent overwrites in that gap; merging the two versions is still a person's job.
