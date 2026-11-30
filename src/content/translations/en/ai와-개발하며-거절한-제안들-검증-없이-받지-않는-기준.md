---
title: "Suggestions I rejected while building with AI: nothing accepted without verification"
description: "I built this service with an AI coding tool, Claude Code. This post isn't about the fact that I used AI, but about which suggestions I accepted and which I rejected, from security downgrades to release-candidate upgrades, and the four criteria I used to decide."
translatedFrom: 2026-11-28T11:10:34.044Z
---

I built this service with an AI coding tool (Claude Code). I handed it a lot of work: reading code, writing drafts, and building tests and verification scripts.

This post isn't about the fact that I use AI, but about which suggestions I accepted and which I rejected. I think the judgment criteria are where the skill is.

## What I delegated and what I decided myself

What I delegated: code exploration, drafting, test drafts, scripts that run scenarios in a browser, and organizing records.

What I decided myself: design direction (for example, the authentication split in part 4), work that changes the production database and when to deploy, and approval of whether a risky operation may go ahead. Where a decision is needed, the AI provides options and reasons, and a person makes the choice.

## How I work

I set a few rules for working with AI.

- Before starting a task, write down how it will be checked (the completion criteria).
- For every task, log the date, the files changed, the decisions and reasons, and the verification results. Write facts and guesses separately, and note anything not confirmed as "unverified."
- Don't call something done before reading the actual output of the verification command.

Thanks to these rules, I could use the logs as evidence when writing this series later. Sentences in the earlier posts like "measured on a local fixture" and "not checked in production" all came from these logs.

## Rejected suggestion 1: a downgrade that isn't an official patch

Running a dependency security audit (npm audit) produced a vulnerability warning for the editor library (Quill), and the tool suggested downgrading one version.

When I checked, there was no officially fixed version for this warning. The latest version was in the same state, and the downgrade suggestion wasn't "move to a fixed version"; it was just moving to a different version.

So I didn't accept it. Instead I kept the defenses covered in part 6 (HTML sanitization on the server and in the browser, and regression checks against malicious HTML). As a result, `npm audit` still shows this one item at a low severity, and I documented why it remains and what defends against it.

## Rejected suggestion 2: a fix that lowers a safeguard

This is the case from part 6. The newly added HTML sanitization library couldn't be loaded in Jest. The fastest fix was to downgrade the library to an older version.

I didn't accept it. Downgrading a security library because of a test environment problem gets priorities backwards. I checked the official docs, fixed the test configuration, and left the library as it was.

## Rejected suggestion 3: one big jump

The ORM's CLI recommended upgrading to a release candidate (RC) of the next major version. I didn't upgrade. I couldn't find a reason to put a candidate, not a stable release, on a live service.

I blocked the opposite direction too. I didn't force a downgrade by a major version to make a vulnerability warning go away. Instead I aligned the CLI, client, and adapter on the same stable version, and reverted a sub-dependency I had previously pinned by force back to the version the maintainers specify.

## A suggestion I accepted with conditions

I didn't reject everything. A vulnerability in one sub-dependency could only be resolved by overriding it with a package from a new major version. That's the kind of change that's risky to take blindly.

So first I read how we actually use that package. We used it only where configuration is read, and didn't use any of the features the major version changed. I also checked the official release notes, and accepted it only after confirming behavior through config loading, client creation, and schema checks.

As a result, `npm audit` went from 19 to 0 on the backend and from 8 to 1 (the Quill item above) on the frontend. Those are the numbers as of September 2026.

## Cases where I caught and fixed the AI's output myself

As described in part 9, the first fix for the translation widget was wrong. Picking the empty option seemed like it would restore the original, but on the real widget it didn't. A fix arrived at by reasoning can be wrong in front of an external service, which is why I verified it against actual behavior.

The same thing happened while writing this series. An overview document the AI put together included the sentence "admin settings change the order and visibility of blocks on each region's home page." Comparing it with the code, the public home page was already not following those settings. Part 3 is that story, and how I restored it is in part 11.

I did the same comparison when writing. A sentence saying "this test blocks it in CI" contradicted the fact that backend tests don't yet block merges in CI, so I fixed it. Sentences claiming I had "experienced" things I never observed were toned down to "this could happen given the code path." This series was also written with AI, and each sentence was checked against the code and the records.

## Criteria for rejecting and accepting

In the end, the criteria come down to four.

- Claims must be verified. Official docs, actual code, or results I ran myself must back them up.
- Be suspicious of fixes that lower a safeguard, such as downgrading a security library or turning off a check.
- Break big changes apart. For major jumps and candidate versions, weigh the gains and risks separately.
- Write down what wasn't verified as unverified.

## What I gained and what I gave up

What I gained is a way of working that uses the AI's speed without letting go of responsibility for the results. When wrong suggestions or overstated sentences came up, the comparison step caught them.

What I gave up is time. Verification and record-keeping take time. And I can't check every suggestion this thoroughly. I concentrate verification on the high-risk areas (payments, permissions, security, data migration) and go lighter on the rest. I have to admit things may slip through on the lighter side.

## Closing

Over ten posts, I wrote down the decisions I ran into while building a multi-tenant service, and the restoration deferred in part 3 continues in part 11. What I learned while putting it together is that the parts I fixed and the parts I haven't fixed yet say much more than the parts I built well.

Rereading the code, I also found several weaknesses I haven't fixed yet. From here on, whenever I change the service, I plan to pick the meaningful fixes and keep writing them up as short posts.

---

*This post was originally published on Velog on 2026-11-05. Original (Korean): [AI와 개발하며 거절한 제안들, 검증 없이 받지 않는 기준](https://velog.io/@du-log/ai와-개발하며-거절한-제안들-검증-없이-받지-않는-기준)*
