---
title: "I added lint to CI, and it didn't run before merging"
description: "After moving the build to CI in part 5, the workflow did only one thing: build and push the image. Lint and type checks were nowhere in CI, and running npm run lint locally failed with 7 errors and 162 warnings. This post is about adding those checks to CI and changing where they run twice."
translatedFrom: 2026-11-27T18:04:28.249Z
---

After moving the build to CI in part 5, the workflow did only one thing: build the image and push it. Lint and type checks were nowhere in CI.

Running `npm run lint` locally, it was failing with 7 errors and 162 warnings. With no lint in CI, those errors couldn't block the image build either. This post is about adding those checks to CI and fixing where they run, twice.

## First, get lint passing

Of the 7 errors, 3 came from app code. Linting only `src` and `scripts` gave 3 errors and 0 warnings, all of them `any` used in place of a type.

The other 4 errors and 162 warnings came from PDF renderer files that a script copies in before the build. They're generated files that aren't committed to the repository, but lint was reading them.

So I excluded the generated folder from linting and replaced the three `any` with types the library exports. After fixing just those two things, errors and warnings both went to 0.

```javascript
globalIgnores([
  ".next/**",
  "out/**",
  "build/**",
  "next-env.d.ts",
  // generated files copied by a pre-build script, so not lint targets.
  "public/pdfjs/**",
]),
```

I didn't loosen any rules. I only excluded files I didn't write; the rules that apply to app code are unchanged.

## A check job, with the image build waiting on it

With lint passing, I could create a check job. It runs install, lint, type generation, and type checking in order, and the image build job waits for it.

```yaml
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npx next typegen
      - run: npx tsc --noEmit

  build:
    needs: check
    # image build steps unchanged
```

Passing on my machine doesn't mean passing in CI. My working folder has the build output folder, generated type files, and the copied PDF renderer files, and CI has none of them.

So I created a fresh, clean worktree and ran the same three steps. I only linked the installed packages folder, and all three steps passed.

The type generation step is there for the same reason. `next-env.d.ts` isn't committed to git.

Deleting that file and running `tsc` still passed. But since `next typegen` regenerates it with the same contents, I added it as a step so the check result doesn't depend on a file left over locally.

## It didn't run before merging

The first workflow only ran on pushes to `main`. A code review pointed this out. If the checks run after merging, you only find out about a commit with broken lint after it's already in `main`.

No image gets built, so broken code isn't deployed. Instead, the server's deploy script becomes the problem.

That script waits for the commit's image to appear, retrying every 20 seconds 30 times, for 10 minutes. If it never finds it, it exits with a message saying "the image wasn't found after 10 minutes" and the Actions URL. Nothing there says the cause was lint.

So I added `pull_request` to the triggers. But if PRs ran the image build too, every PR would push an image to the registry. So the build job got a condition.

```yaml
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  build:
    needs: check
    if: github.event_name != 'pull_request'
```

When I opened a real PR, `check` passed and `build` showed as `skipped`.

## Measured times, and what it still doesn't block

These are times from the GitHub run history. On the PR, `check` took 1 minute 11 seconds. After merging, on `main`, the first run's `check` took 74 seconds and the image build 141 seconds.

The second run, from a merge right after, had `check` at 35 seconds and the build at 77 seconds. I didn't check why the second was shorter.

The two merges were 14 seconds apart. There's a setting that runs only one run at a time per branch, so the second run waited until the first finished.

The image for the second merge commit appeared 5 minutes 24 seconds after its run was created. That's within the deploy script's 10 minutes, but back-to-back merges shrink that margin.

The gain is that lint and type errors show up on the PR before merging. What I gave up is time until the image appears: the check time is now added in front.

And these checks don't block merging. This repository has no branch protection rules, so nothing stops a merge when `check` fails.

Making it a required check means changing the repository settings, and I haven't done that yet. For now the check is a step that reports failures early, not one that blocks them.

---

*This post was originally published on Velog on 2026-11-06. Original (Korean): [CI에 린트를 붙였더니 합치기 전에는 돌지 않았다](https://velog.io/@du-log/where-to-put-ci-checks)*
