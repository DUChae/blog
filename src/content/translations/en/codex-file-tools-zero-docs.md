---
title: "Why Codex produced zero docs, saying it had no tools to read files"
description: "I clicked Create draft and got nothing back. I ran it three times that day, and each time Codex ended by saying it had no local file tools to read the instructions and existing docs. Two days earlier, the same engine had produced docs for another project."
translatedFrom: 2026-11-28T23:38:58.324Z
---

I clicked the Create draft button and the result was empty. I ran it three times that day, and all three times Codex ended with the message "I couldn't write the draft because there are no local file tools to read the instructions and existing docs." Two days earlier, the same engine had produced docs for a different project.

> Problem: creating a draft with Codex ended with 0 files. It had worked two days earlier.
> Cause: the instructions said "read with file tools, not the shell", but Codex only has a shell.
> Fix: the read rule is now filled in differently per engine. Codex reads with read-only shell commands.

## Three runs, zero files each time

This app passes what's written on the decision board to an AI CLI to produce draft docs like `AGENTS.md` and `docs/*.md`. You pick the engine from Claude Code, Codex CLI, and Antigravity CLI, and each job leaves a progress log in `job.json`.

The logs from the three failed jobs looked the same. The first job ran `git rev-parse --show-toplevel` three times and stopped. The other two ran no commands at all. The final message every time was "there are no file tools".

```text
run /bin/bash -c 'git rev-parse --show-toplevel'
run /bin/bash -c 'git rev-parse --show-toplevel'
run /bin/bash -c 'git rev-parse --show-toplevel'
0 files were created ... there were no local file tools to read the specified instructions and templates ...
```

This is a shortened version of the actual progress log. The app marked the job as failed with "No draft files were created."

## The culprit was a sentence that had been there for over a month

At first I suspected something that had changed in the meantime. I checked the Codex CLI install date and the config file's modification date, but both were earlier than the day it worked. So I opened the success log from two days before and compared.

```text
run 'git -C <instructions repository> show HEAD:SKILL.md HEAD:references/template-structure.md ...'
run 'git -C <instructions repository> ls-files templates examples'
run 'git diff --no-index --no-ext-diff --no-textconv /dev/null <target folder>/plan.md'
```

On the day it worked, Codex read the instruction files with `git show` instead of `cat`. It read `plan.md` in the target folder, which wasn't a git repository, with `git diff --no-index /dev/null file`. Compared against an empty file, the whole file comes out as added lines.

The reason it took this detour was in the instructions, in this sentence from the generation prompt (`app/prompts/generate.md`):

```text
명령은 git log, git status, git ls-files, git branch, git rev-parse 같은 조회만 쓴다.
파일 목록, 찾기, 검색, 읽기는 셸 명령(ls, find, cat, grep) 대신 파일 도구로 한다.
```

(Roughly: "Use only query commands such as git log, git status, git ls-files, git branch, git rev-parse. List, find, search, and read files with file tools instead of shell commands (ls, find, cat, grep).")

That sentence was written for the Claude Code engine. The app runs Claude Code with `--allowedTools Read Glob Grep "Bash(git log:*)" ...`. Claude Code has file tools, and its shell is limited to git queries. So "file tools instead of the shell" was the right guidance.

Codex is different. The app runs Codex with `--sandbox workspace-write`, and Codex reads files through shell commands. It has no separate file-reading tool. To follow the instructions, it has to read using only git commands. Two days earlier Codex found the `git show` workaround; this time it didn't. And this time the target folder wasn't a git repository either.

That sentence had been there since the October 21 commit. It only worked all that time because Codex found a workaround.

## Filling in the read rule per engine

There were two options. One was to loosen the sentence for all engines. But if Claude Code uses `cat`, which isn't on its allow list, the job can end on a permission denial. That's why the instructions say "using a command that isn't allowed can end the job on the spot."

So I replaced that line in the instructions with a `{{READ_RULE}}` placeholder and had the matching sentence for the engine inserted when a job starts. Below is a shortened version of the actual code.

```diff
 // app/prompts/generate.md
-   - 명령은 git log ... 같은 조회만 쓴다. 파일 ... 읽기는 셸 명령 대신 파일 도구로 한다.
+   - {{READ_RULE}}

 // app/server/jobs.ts
+    // Codex has only a shell, no file tools.
+    READ_RULE: engine === "codex"
+      ? "파일 ... 읽기는 읽기 전용 셸 명령(ls, find, rg, grep, cat, head, sed -n)과 git 조회로 한다. 대상 프로젝트 폴더와 지침 폴더의 파일을 만들거나 고치거나 지우는 명령은 쓰지 않는다."
+      : "명령은 git log ... 같은 조회만 쓴다. 파일 ... 읽기는 셸 명령 대신 파일 도구로 한다. ...",
```

(The Codex rule says to read files with read-only shell commands (ls, find, rg, grep, cat, head, sed -n) and git queries, and not to run commands that create, modify, or delete files in the target project folder or the instructions folder. The other engines keep the original rule.)

The function that fills in placeholders stops generation if a key is missing. The template contract test from post 8 checks this function, so I added `READ_RULE` to the test's key list too.

There's a tradeoff. For Codex, "don't modify anything" is enforced only by the instructions, not by permissions. In the app's config, the Codex sandbox only allows writes in the working folder, but it doesn't restrict reads. The rule not to open secret files is also instruction-only for Codex. That was already the case before this fix, and it's noted in a code comment.

## What I verified and what I haven't yet

I ran a short instruction with the same sandbox options as the app (`codex exec --sandbox workspace-write --skip-git-repo-check --ephemeral`). Codex read the first line of `SKILL.md` in the instructions folder with `head -n 1` and listed the target folder with `ls -A`. Reading through the shell worked fine.

The full test suite and type check also passed. But I haven't rerun draft generation from scratch with the fixed app. That needs the running server restarted, so I haven't confirmed it yet. The fix is pushed to a separate branch and not merged yet.

One lesson came out of this. "Tools" in the instructions means something different for each engine. When adding an engine, first check which tools it actually has.

---

*This post was originally published on Velog on 2026-11-27. Original (Korean): [Codex가 "파일을 읽을 도구가 없다"며 문서를 0개 만든 이유](https://velog.io/@du-log/codex-file-tools-zero-docs)*
