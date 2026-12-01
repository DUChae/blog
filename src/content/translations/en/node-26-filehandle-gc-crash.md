---
title: "Passing locally, the API died only in CI: Node 26 and an unclosed FileHandle"
description: "After I pushed a new feature, two integration tests failed only in CI. What ended as a warning on local Node 24 was killing the API process on CI's Node 26. This is how I reproduced it by m…"
translatedFrom: 2026-12-01
source: obsidian
---

I pushed a new feature and the Node test job in CI failed. It was 2 of 85 tests, both integration tests that call the capture API. The failure reason was just `unknown`, and the same tests passed locally.

> **Summary**
> Problem: Two integration tests failed only in CI, and the cause was the capture API process dying during the test.
> Cause: A file handle left open while streaming a thumbnail ends the process on Node 26 when it gets garbage collected. On local Node 24 it was only a warning.
> Result: After changing it to read the whole file, close it right away, and then send it, 3 failures in 5 repeated runs on Node 26 became 0.

## Local and CI ran different Node versions

The first thing I looked at was the environment difference. Local was Node 24.20, and CI and the deployment image were Node 26.

Running the same tests against a local MySQL, all 3 passed. So I downloaded a Node 26 binary separately and ran the same tests. The first run had 3 failures, and two more runs both passed. Matching the version reproduced it, but it was a failure that didn't happen every time.

## The API process was dying

The tests start the API as a separate process and call it over HTTP. When I captured that process's error output during the tests, the process had ended with `ERR_INVALID_STATE`. It was the error Node raised when trying to close a FileHandle that had been garbage collected while still open.

At the time, the thumbnail response was sent like this. Open the file first, create a stream from that handle, and pipe it into the response. The reason for opening it first was so the whole file could still be sent even if a new thumbnail replaced and deleted the file in the meantime.

Here is the path as I put it together. The receiving side closes the connection as soon as it has the whole image. Then the response stream stops making progress, and the handle I opened myself stays open. When that handle is garbage collected later, Node 24 only leaves a warning, but Node 26 ends the process. I believe the failure was intermittent because the timing of garbage collection differs from run to run.

## Dropping the stream

Thumbnails are around 1MB. There wasn't much reason to send them in streamed chunks. So I changed it to read the whole file, close the handle right away, and then send it. Below is a shortened version of the actual change.

```diff
- const handle = await open(file).catch(() => null);
- const size = (await handle?.stat())?.size;
- res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': size });
- const stream = handle.createReadStream();
- stream.on('error', () => res.destroy());
- stream.pipe(res);
+ // read it all, close right away, then send. No open handle is left behind
+ const data = await readFile(file).catch(() => null);
+ res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': data.length });
+ res.end(data);
```

Once read, the data is in memory, so the whole file can still be sent even if it gets replaced and deleted in the meantime. The original reason for opening it first still holds. The code also got 12 lines shorter.

There was another option. Attach cleanup code that closes the handle when the connection drops. But rather than covering every such path, not holding the handle for long was simpler.

## Result

I ran the integration tests 5 times each with the same Node 26 binary to compare.

| Code | Failures in 5 runs on Node 26 |
| --- | --- |
| Sending as a stream (before) | 3 |
| Reading the whole file and sending (after) | 0 |

Then I ran the full test suite on both Node 24 and Node 26, and everything passed. The check that brings up the full compose stack from the deployment image also passed, and all three CI jobs succeeded.

This bug wasn't only a test problem. The deployment image is also Node 26, so in production, the API could have died the same way when someone closed the connection while downloading a thumbnail. It surfaced before deployment because CI was already running on the matching version.

Some things remain. Loading the whole file into memory was chosen because thumbnails are around 1MB. If much larger files need to be sent, it would go back to streaming, and then cleanup that closes the handle on a dropped connection has to come with it. I also didn't confirm in an official changelog why Node 26 changed from a warning to ending the process.

The next post is about adding an API on top of this queue-based service that waits and answers right away.
