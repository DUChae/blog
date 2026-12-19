---
title: "Running several AI workers for a day, I added four lines to the shared rules"
description: "On a day of running several AI workers in parallel, the same kinds of permission prompts and conflicts kept coming back. Instead of refusing each one and moving on, four of them were turned…"
translatedFrom: 2026-12-19
source: obsidian
---

For one day I ran several AI workers and split features among them. Each worker has its own working folder, and a coordinator agent writes the briefs and re-checks the results. By the afternoon, the same kinds of problems kept coming back, moving from one worker to the next.

> **Summary**
> Problem: Three workers tried to run commands that revert test screenshots, parallel folders collided on test ports, and an AI session in another repository kept raising permission prompts.
> Cause: The rules were scattered across briefs or did not exist, so each worker made the same call from scratch.
> Fix: Lines were added to the shared rules document, the other session got rules that avoid prompts, and a setting now asks me before a worker starts.

## Three workers tried to revert test screenshots

Some browser tests take a screenshot on every run and overwrite it in the repository's evidence folder. When a worker runs the tests, 10 screenshots unrelated to its task show up as changed files.

That day, three workers tried to clean them up. Two used `git restore`, and one used `git checkout <commit> -- <file>` to pull files from an old commit. The coordinator agent refused all three. Its guidelines say commands that discard uncommitted changes are not run without confirmation.

Refusing alone means the next worker runs the same command. So one line went into the shared rules that every worker reads.

```diff
+ Do not revert test-regenerated evidence/*.png (including others') with git restore
+ or git checkout --. Leave them uncommitted and the coordinator cleans up.
+ Commit only the captures you took yourself, with git add <file>.
```

The worker that wanted to show a test failing on the old code got another route: commit first, then make a separate temporary working folder and run the old commit there.

## The ports collided by one

Parallel working folders split their test server ports with `E2E_PORT`. But the fake test server uses `E2E_PORT + 100` and the preview server uses `+ 101`.

| Working folder | E2E_PORT | Fake server (+100) | Preview (+101) |
| --- | --- | --- | --- |
| One | 4663 | 4763 | **4764** |
| Next | 4664 | **4764** | 4765 |

Ports were assigned one apart, so the +101 of one folder always hit the +100 of the next. One worker's test server failed to start with `EADDRINUSE`, and that worker wrote the cause in its report. It moved to port 4693 and finished its tests.

The coordinator agent kept the port rule and changed the spacing instead. Worker ports are now at least 10 apart, and this was attached to the shared rule line above. The very next worker's port was moved on the spot.

## An AI session in another repository kept raising prompts

On the same day, an AI session was running in another repository. It raised a safety prompt every time it used a risky command, and someone had to watch the terminal each time. I told the coordinator agent to take over those prompts.

The coordinator agent read that terminal and judged each command.

| Command that prompted | Decision |
| --- | --- |
| Force-removing a local container started for a test | Judged safe and reported |
| Killing processes by name pattern (`pkill -f`) plus force-removing a container | Cancelled |
| An `echo` whose text contained a risky command | Judged a false positive and allowed |

After the cancel, it sent a document with rules for working without prompts. In short:

- Save the PID when starting a process and stop it only by that PID.
- Start test containers with `docker run --rm` and stop them with `docker stop`.
- Do not use revert or force-delete commands; if one is really needed, write it in the questions document and ask.

Even after the rules, one more prompt came up. This time it was not a command but text printed with `echo` that contained risky command words. The safety check looks only at the characters on the command line. So a line was added: write such text with the file-writing tool, not on the command line.

## Before starting a worker, it asks me

I asked to be asked first, before a worker starts, whether to use a worker or have the coordinator agent do it directly. I asked for this in this project only.

Along with the coordinator agent's memory note, it went into settings too. The Claude Code permission settings put the worker start command under "ask", and a PreToolUse hook catches the same command. The real files are simplified here.

```json
{
  "permissions": { "ask": ["Bash(orca orchestration worker-start:*)"] },
  "hooks": { "PreToolUse": [{ "matcher": "Bash",
    "hooks": [{ "type": "command", "command": ".claude/hooks/ask-worker-start.sh" }] }] }
}
```

When the command contains the worker start text, the hook returns `permissionDecision: "ask"` with a message. A prompt then appears before the command runs. Both files are personal settings and are not in the repository.

When it asks, the coordinator agent picks which AI and model to use and gives the reason. I only have to choose.

## All four lines had the same shape

Each of the four could have ended with one refusal or one fix. Then the next worker or the next conversation would have made the same call from scratch.

So at each point where a call kept repeating, the call moved into a document or a setting: into shared rules every worker reads, not a single brief, and into settings the tool enforces, not memory. I have not yet checked whether these rules prevent the same problems on the following days.
