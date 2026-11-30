---
title: "Why setting an API key makes the app treat you as logged out"
description: "The easiest way to call an AI is an API key, but this app strips API keys from the environment before running a CLI and shows a key-authenticated CLI as not logged in. This post explains why it runs installed CLIs on subscription login only, how the engine list changed, and how each engine's read permissions are restricted."
translatedFrom: 2026-11-29T00:03:44.051Z
---

The easiest way to call an AI is an API key. But this app removes API keys from the environment before it runs a CLI. A CLI logged in with a key shows up as "not logged in".

> Problem: a local tool had two ways to call an AI: an API key or a CLI subscription login.
> Decision: run the already-installed CLI non-interactively, and block the API key path.
> Result: three engines remain, Claude Code, Codex CLI, and Antigravity CLI, and 17 key-related environment variables are removed on every run.

## The first two engines

On the first day of building the app, I hooked up two engines: Claude Code (`claude -p`) and Codex CLI (`codex exec`). Both have a mode that runs once in the terminal with no conversation and returns the result.

Using a CLI had one more advantage: the AI can read the project folder directly. The app doesn't have to pick files and paste them into the prompt; the CLI finds and reads them itself.

## Subscription login only

I set the direction the same day, while adding Gemini CLI. The commit title is "Switch to subscription login only". The actual code looks like this (simplified).

```diff
+export const API_KEY_ENV = [
+  "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", /* 14 more */
+];
+
+function cliEnv(extra) {
+  const env = { ...process.env };
+  for (const k of API_KEY_ENV) delete env[k];
+  return { ...env, ...extra };
+}
```

The list includes not just keys but also variables that turn on cloud billing paths like Bedrock and Vertex. If even one is left, the CLI might go that way instead of using the subscription, so those get removed too. Nine login-check tests went into the same commit.

## The engines changed several times

The engine list kept changing for a week. In commit order:

| Date | Change |
| --- | --- |
| October 14 | Claude Code, Codex CLI, Gemini CLI |
| October 15 | Added in-app Gemini login |
| October 20 | Added Cursor |
| October 21 | Removed Cursor, replaced Gemini with Antigravity CLI |

The commits don't record why Cursor was added and then removed. All I can confirm is that the switching commit deleted the Gemini hook file and added new Antigravity tests.

## Read permissions are restricted per engine

Each CLI sets permissions differently, so each engine gets its own handling.

- Claude Code uses `--allowedTools` to allow only reading, finding, and query commands like `git log` and `git status`.
- Codex uses `--sandbox read-only` for read-only tasks, and when writing drafts it allows writes only inside the draft folder.
- Antigravity gets a permissions file created in a temporary config folder on every run.

## What I gained and what I gave up

The gain is that there's no key management. The app stores no keys anywhere, and the CLIs it runs aren't billed through keys left in the environment. Because the CLI reads files directly, the app doesn't need to paste file contents into the prompt either.

What I gave up is consistency. Each CLI has its own output format, login check, and permission setup, so engine-specific branches piled up in `engines.ts`. There's also the risk that things break when a CLI updates.

The next post is about not touching team docs when joining someone else's team repository.

---

*This post was originally published on Velog on 2026-11-25. Original (Korean): [API 키를 넣으면 오히려 로그인 안 된 걸로 처리하게 만든 이유](https://velog.io/@du-log/api-키를-넣으면-오히려-로그인-안-된-걸로-처리하게-만든-이유)*
