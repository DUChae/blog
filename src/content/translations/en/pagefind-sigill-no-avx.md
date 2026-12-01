---
title: "I installed Pagefind to add search, and all I got was a silent exit 1"
description: "While adding Pagefind search to my blog, the latest version, 1.6.0, ended with exit 1 and no message on my PC. The binary was actually dying with SIGILL, and the npm wrapper was hiding that…"
translatedFrom: 2026-12-01
source: obsidian
---

My blog had grown to 146 posts without any search. Since it's a static site, I picked Pagefind, which runs without a server, and installed it with `npm install -D pagefind@1.6.0`. To check the install I ran `pagefind --version`, and nothing was printed. The exit code was 1, and there was no error message.

> **Summary**
> Problem: Pagefind 1.6.0 ended with exit 1 and no message.
> Cause: The binary died with SIGILL (a CPU instruction the CPU doesn't support), and the npm wrapper turned the signal into exit 1, so the reason never showed up.
> Result: I pinned 1.5.2, which runs on the same PC, and put only the bodies of the 146 posts into the search index.

## Even printing the version failed silently

The symptom was simple. Even the version check failed, so it broke before I had added it to the build.

```text
$ npx pagefind --version
$ echo $?
1
```

I was planning to change the build script to `astro build && pagefind --site dist`. Left as it was, the build would have failed for no visible reason right after the Astro build finished. I never ran an actual build with 1.6.0. The version check stopped me first.

## Running the binary directly, skipping the wrapper

The `pagefind` command is a thin wrapper written in Node. It finds the real binary inside the package for your OS (`@pagefind/linux-x64`), runs it, and returns its exit code. So I ran the binary directly.

```text
$ node_modules/@pagefind/linux-x64/bin/pagefind_extended --version
Illegal instruction
$ echo $?
132
```

This is where the real reason showed up for the first time. 132 is 128 plus signal number 4 (SIGILL). It means the process died because the CPU hit an instruction it doesn't know.

So why did the wrapper say nothing? When I opened the wrapper code, the answer was in the last line. Below are only the relevant lines from the actual code.

```js
const processResult = spawnSync(binaryPath, args, { stdio: [process.stdin, process.stdout, process.stderr] });
process.exit(processResult.status ?? 1);
```

When a child process is killed by a signal, `spawnSync` returns `status` as `null` and `signal` as `'SIGILL'`. The wrapper only looks at `status` and exits with 1 when it's `null`. The signal is thrown away. With `--verbose` you get as far as `Process exited with status null`, but it never says that this was SIGILL.

```text
{ status: null, signal: 'SIGILL' }
```

The result above comes from running the same binary with `spawnSync` and printing the return value as is.

## Checking the CPU and running older versions

SIGILL means the binary uses an instruction this CPU doesn't have. My PC has an Intel Pentium Gold G6405. The flags in `/proc/cpuinfo` showed SSE4.2 and POPCNT, but no AVX, AVX2, BMI, or FMA.

Next, I downloaded older binaries and ran the same command.

| Version | `pagefind_extended --version` | Exit code |
| --- | --- | --- |
| 1.6.0 | Illegal instruction | 132 |
| 1.5.2 | pagefind 1.5.2 | 0 |
| 1.4.0 | pagefind 1.4.0 | 0 |

The environment was Linux on WSL2 with a Pentium Gold G6405. I didn't confirm exactly which instruction in 1.6.0 is the problem. I didn't disassemble the binary, and I didn't look for evidence in the release notes. What I confirmed goes only as far as "on this CPU, 1.6.0 dies with SIGILL and 1.5.2 runs." The missing AVX is a likely cause, but it isn't confirmed.

## Pinning 1.5.2 and narrowing the index

If I kept 1.6.0, `npm run build` would break on this PC. So I went down to 1.5.2. A range like `^1.5.2` could bring 1.6.0 back on the next install, so I pinned the exact version. Below are only the changed lines from `package.json`.

```diff
   "scripts": {
-    "build": "astro build",
+    "build": "astro build && pagefind --site dist",
   },
   "devDependencies": {
+    "pagefind": "1.5.2",
```

I limited the index to post bodies from the start. The whole site has 277 pages, but `data-pagefind-body` is only on the element that wraps the post body, so the index holds just the 146 posts. As a result, the home page, list pages, and tag pages don't show up in search results.

Once the version was sorted out and I ran a search, the result titles looked wrong. This blog keeps a Korean title and an English title on the same page and shows one of them with a language toggle. But the search results showed both titles from the `h1` stuck together, like "음원 정산을 프로그램으로 옮기기까지From one person spending days in Excel...". I fixed it by adding a separate hidden element that holds only the original title.

```diff
 <h1><PostText post={post} /></h1>
+<span data-pagefind-meta="title" hidden>{title}</span>
```

## What I confirmed and what I still don't know

Running `npm run build` locally, Pagefind prints "Indexed 146 pages" after the Astro build. I opened the search page with Playwright and searched for `정산` and `settlement`. Both returned 3 results, and the titles showed only the Korean original. The English translations are in the body index too, so English search terms also find posts.

What I gained is that the local and deploy builds use the same Pagefind version. What I gave up is everything after 1.6.0. While I stay on 1.5.2, I don't get the new version's features and fixes. Before upgrading, I need to check that the new version runs on this CPU.

At the time of writing, I haven't confirmed that Pagefind runs fine on the Cloudflare Pages build servers. This time, I found the reason only when I skipped the wrapper and ran the binary directly. If a native tool wrapped in an npm wrapper ends with exit 1 and no message, running the binary directly may show you the signal.
