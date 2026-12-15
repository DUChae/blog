---
title: "I added shutdown signal handling to a Node server, and CI started hanging at 30 seconds"
description: "A Node server running as PID 1 in a container ignored SIGTERM, so I added server.close(). Then a browser test that starts and stops the server sometimes hit its 30 second limit. This is how…"
translatedFrom: 2026-12-15
source: obsidian
---

CI on the PR that added shutdown handling failed on one admin dashboard test. The only error was "Test timeout of 30000ms exceeded", and the same test had passed when I ran the full suite locally.

> Problem. After I made the server exit through `server.close()` on a shutdown signal, a browser test that starts and stops the server sometimes hit 30 seconds.
> Cause. If a connection was still in use at the moment shutdown began, `server.close()` never finished.
> Result. Closing the remaining connections after 3 seconds took the test from 5 failures in 8 local runs to 8 passes. Along the way I also cut total CI time from a little over 5 minutes to 2 minutes 38 seconds.

## Why I added shutdown handling

The chatbot server runs in a Docker container with `CMD ["node", "server/main.ts"]`. Started this way, Node is PID 1 inside the container. Linux does not apply the default action of a signal to PID 1 when no handler is installed, so Node simply ignores the SIGTERM that `docker stop` sends. Docker then waits 10 seconds and kills it with SIGKILL.

I did not measure those 10 seconds in production. "SIGTERM not handled" was on the review list, and a forced kill does not clean up in-flight requests or the SQLite connection, so I decided to fix it.

The first version was the common approach in the example below. It is not the actual code but a generalized example with the same structure.

```ts
// Example: a common shutdown for a Node http server
import { createServer } from "node:http";

const server = createServer(handler);
server.listen(3000);

process.once("SIGTERM", () => {
  // Stop taking new connections; the callback runs once all open connections end
  server.close(() => {
    db.close();
    process.exit(0);
  });
  // Close keep-alive connections that are idle right now
  server.closeIdleConnections();
});
```

When I started the server locally and sent SIGTERM, it exited with code 0 in 21 ms.

## The failing test starts and stops its own server

The failing dashboard test spawns a separate server process inside the test. It attaches a fake AI gateway, sends five questions, then opens the admin screen in a browser and checks the numbers. At the end it stops the server in `finally`.

Generalized, the test looks like this.

```ts
// Example: a test that starts and stops a server process
const child = spawn(process.execPath, ["server.js"]);
try {
  // send requests and check the screen in a browser
} finally {
  child.kill(); // SIGTERM
  await once(child, "exit"); // wait until the server process exits
}
```

When I ran that test 8 times locally with one worker, 5 runs failed on a timeout at about 30 seconds. The page snapshot at the moment of failure showed the dashboard numbers all rendered as expected. The checks had passed, and the test was stuck at `await exited`, waiting for the server to stop.

## My first guess was wrong

At first I suspected keep-alive connections: a connection the browser left open would stop `server.close()` from finishing. So I sent one request through a keep-alive agent, kept the connection open, and sent SIGTERM. It exited normally in 21 ms. `closeIdleConnections()` was already closing connections that were sitting idle.

What remains is a connection that was not idle at the moment shutdown began. `closeIdleConnections()` only closes connections that are idle when it is called. A connection that becomes idle later, or keeps being used, stays open, and `server.close()` waits for it to end. I did not confirm which request the admin screen was making at that point, so this part is a guess. What I did measure is that the fix below changed the result.

## Wait 3 seconds, then close the remaining connections

The fix is one line. Applied to the earlier example, it looks like this.

```diff
 process.once("SIGTERM", () => {
   server.close(() => {
     db.close();
     process.exit(0);
   });
   server.closeIdleConnections();
+  // If a connection keeps being used, close never finishes, so cut the rest after a short wait
+  setTimeout(() => server.closeAllConnections(), 3_000).unref();
 });
```

Calling `closeAllConnections()` right away would also cut in-flight requests, so it waits 3 seconds. That fits inside the 10 seconds before Docker forces a kill. The timer has `unref()`, so if every connection ends earlier, the timer does not keep the process alive.

| | Before | After |
| --- | --- | --- |
| Dashboard test, 8 runs (local, 1 worker) | 5 failures (timeout at about 30 s) | 8 passes |
| PR CI | Failed | Passed |

## I also cut CI time

While looking for the cause, I checked how long each CI step took. Out of a little over 5 minutes in total, browser tests took 245 seconds. Tests inside a file only ran one after another, and the worker count was the default.

The change is three lines of config. Tests inside a file can now be split across workers, and CI uses 4 workers. Only the admin test file, which writes records to a shared server DB, keeps running in order. In CI, a failed test is also retried once.

```ts
// Example: Playwright config
export default defineConfig({
  fullyParallel: true, // split tests inside a file across workers too
  workers: process.env.CI ? 4 : undefined,
  retries: process.env.CI ? 1 : 0,
});

// at the top of a test file that uses shared state
test.describe.configure({ mode: "default" }); // only this file runs in order
```

Here are the results. Running locally with the CI settings twice, all 83 tests passed and the time went from 4.3 minutes to 1.7 minutes. PR CI took 2 minutes 38 seconds in total, with browser tests at 1.5 minutes. No tests were retried.

Retries cut both ways. If a test that fails now and then, like this shutdown problem, passes on the retry, the PR is not blocked. The signal pointing to the cause shrinks to a single "flaky" label. So the flaky label in CI results needs an occasional look.

The shutdown handling is not deployed to production yet. I will check how many seconds `docker stop` actually takes when it is deployed.
