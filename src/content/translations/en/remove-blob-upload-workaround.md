---
title: "Why I removed a serverless workaround after moving to our own server"
description: "A single image compression request was making two round trips to external storage. That structure made sense on Vercel, but after moving to our own server only the extra steps remained. This post covers removing that structure and simplifying the compression API."
translatedFrom: 2026-11-28T11:04:33.920Z
---

A single image compression request was making two round trips to external storage. That structure made sense on Vercel, but after moving to our own server only the extra steps remained. This post is about removing that structure and making the compression API simpler.

## The flow in the Vercel days

In the old structure, compressing one image went like this. The browser called a route that issued an upload token, then used that token to upload directly to Blob storage. After that it sent the Blob URL and the options to the compression API as JSON.

The server side, read from git history and trimmed, looked like this.

```ts
// compression API in the old structure, trimmed
const { sourceUrl, filename, mimeType } = await req.json();

const source = await fetch(sourceUrl);              // server downloads it again from Blob
const input = Buffer.from(await source.arrayBuffer());

// ... sharp processing ...

const blob = await put(outputPath, output, { access: "public" });
await del(sourceUrl);                               // delete the original
return NextResponse.json({ outputUrl: blob.url });
```

The server downloaded the original, processed it, uploaded the result back to Blob, and returned just the URL. A cron job that ran once a day deleted result files under `optimized/` that were more than 24 hours old.

The reason for doing it this way is written in the project docs. It was to avoid sending large files to a serverless function as a request body.

## On our own server, only the steps remain

When you run the server yourself, the request body size limit is set by the server config. The problem that external storage had been working around was gone, but the steps built to avoid it were still there.

The token-issuing route, the direct upload from the browser, the server's re-download, the result upload, the original deletion, and the daily cron were all tied to external storage and its access key. Leaving them in place after the move would mean files making a lap outside the server.

## Accept multipart, return binary

The new structure is simple. The browser sends the file and options as multipart, and the server returns the processed image as the response body.

```ts
const form = await req.formData();
const file = form.get("file");
const input = Buffer.from(await file.arrayBuffer());

// ... sharp processing ...

return new NextResponse(new Uint8Array(output), {
  headers: {
    "Content-Type": outputMime,
    "X-Original-Size": String(originalSize),
    "X-Optimized-Size": String(output.length),
    "Content-Disposition": "attachment",
    "Cache-Control": "no-store",
  },
});
```

Size information goes in headers instead of JSON. The browser turns the response into a `blob:` URL and uses it for the preview and download. The result isn't stored anywhere on the server, so there's nothing to delete.

## Capture is the one place that needs storage

One place still needs storage. For web page capture, the user selects a region from the result, crops it, and then compresses it, so the server has to hold on to the original capture.

The capture PNG is saved to a container volume under a server-generated UUID as the filename. The compression API can accept a `captureId` instead of a file, and that value only reaches the disk after passing a UUID-format regex. The same check also blocks path traversal.

```ts
const CAPTURE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
```

Cleanup runs in the background when a capture request comes in, instead of on a cron. It deletes files older than 24 hours, but runs at most once every 10 minutes per process.

## Responsibilities that came back to the server

The gain is a structure where requests only go back and forth with the server. The external storage key, the token route, the deletion step, and the cron are gone, and capture is the only thing stored as a file. I didn't measure how much processing time changed after this switch.

There were costs too. First, the server now receives large bodies directly, so the upload limit is set by the server config. The current setting is 100MB.

Second, temp file cleanup only runs when a capture request comes in. With no requests, expired files stay on disk, and since the last cleanup time is kept in process memory, each process tracks it separately.

Third, the whole original file is still loaded into server memory. The old structure also loaded the downloaded body into memory in full, so this isn't a new cost.

---

*This post was originally published on Velog on 2026-11-05. Original (Korean): [서버리스용 우회 구조를 자체 서버에서 걷어낸 이유](https://velog.io/@du-log/remove-blob-upload-workaround)*
