---
title: "CI broke the day after an admin edit, so I separated the tests from production content"
description: "After I moved the answer source into a database, admin edits get committed to the repository every night, and tests unrelated to the code broke on those commits. I split the tests onto fixe…"
translatedFrom: 2026-12-14
source: obsidian
---

In the morning, CI on main was red. The commit that came in overnight was made by the server, not a person, and not a single line of code had changed. An admin had only created one FAQ and one link button during the day.

> Problem. When an admin edited answers in production, feature tests broke on the nightly export commit.
> Cause. The feature tests read the real answer content that admins change.
> Fix. I gave the tests their own fixed fixtures and kept the real-content checks separate. After I also split the eval questions read by the save check, every merge check passed.

## The tests broke while the code stayed the same

In part 7, I moved the answer source from repository files to a server database. The server commits whatever admins changed to the repository's main branch every night. CI runs on that commit too.

The first failure was an admin feature test. It expected a new FAQ id to end with `-1`, but the server created `-2`. That night's export had already put a `-1` document with the same date into the repository, so the server behaved correctly.

When I changed the regex to `-\d+$`, the browser test broke instead. The link button an admin created had the same name and path as an existing button, so the selector for "edit the company intro button" matched two elements. Playwright fails when it finds two where it expects one.

## Tests that read real content were the problem

Both failures had the same cause. The tests that check features were reading the `knowledge/` and `data/` files that admins change in production. That was fine when only people changed those files. Once the source moved to the database, an admin's normal work could break CI the next day.

I blocked the duplicate button separately. The server now rejects a button whose path matches an existing one. But that only stops one symptom. If an admin renames a document or deletes a button, another test that relied on that name can break again.

## I split them onto fixed fixtures

I put test-only content in `tests/fixtures/`. I copied the 52 documents and 5 data files the tests need, and wrote in the README that the fixtures are not updated when production content changes.

The widget bundles the answer content at build time. So I gathered the code that reads that content into one module, `src/bundled-raw.ts`, and swapped it for the fixture only in the Vite config used by browser tests. Below is an example config showing the same approach.

```ts
// Example: in the test Vite config, swap only the content module for the fixture
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    alias: {
      "./content-data": fileURLToPath(
        new URL("./fixtures/content-data.ts", import.meta.url),
      ),
    },
  },
});
```

The admin server already takes its content folder from the `CONTENT_DIR` environment variable. I passed `tests/fixtures` to the server that Playwright starts. I confirmed the production bundle was unchanged by checking that the bundle hash was the same before and after the split.

I did not split every test. The full content check, which verifies that real content follows the rules, and the eval question check read production content on purpose. If I split those too, CI would not notice when an admin saved broken content.

## After the merge, 27 tests broke

After merging the split, I merged main into a content branch I had been working on separately. It had 4 new guide documents and 4 eval questions that expect them. Then 27 unit tests and 8 browser tests failed.

Before saving, the admin server reruns the eval questions and rejects the save if any question newly gets a wrong answer. But that check imported the eval question file directly in code.

```ts
// Example: before, the check imported the eval question file directly
// import cases from "../content/cases.json" with { type: "json" };

// Now it takes the content folder and reads the file under it
export function readCases(rootDir: string): Case[] {
  return JSON.parse(readFileSync(join(rootDir, "cases.json"), "utf8"));
}
```

The content was the fixture, but the eval questions were still the real file. The real eval questions expected the 4 new documents, which the fixtures did not have, so every save inside the tests was rejected as "this creates a new wrong answer." I changed the check to read the eval questions under `CONTENT_DIR` too, and put a separate set of eval questions that pass on the fixtures into the fixture folder.

During the split I found and moved the content files, but I missed a file tied in by an import inside the check code. Each branch passed on its own. It did not show up until I ran the result of merging with main locally.

## How it is split now

| Check | Content it reads | When an admin edits production |
| --- | --- | --- |
| Feature unit tests, browser tests | Fixtures and fixed eval questions | Not affected |
| Full content check, eval question check | Real content and real eval questions | Fails if the content is broken |
| Admin save check (production server) | Real content and real eval questions | Rejects the save if an eval question newly fails |

For each PR, I ran the unit and browser tests locally on the result of merging main, and CI on main passed after the last merge. Since the save check blocks with the real eval questions, I expect normal admin edits will no longer break the nightly export commit. But as of writing, I have not yet confirmed that the first export commit after the split passes.

I gave something up too. Fixtures drift from real content over time. Problems that only appear in production content are now left to the two real-content checks, not the feature tests.
