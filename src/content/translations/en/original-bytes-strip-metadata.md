---
title: "Why I return the original when compression makes the file bigger"
description: "Re-encoding a file that is already well compressed can produce a result larger than the original. A compression tool handing back a bigger file is odd, so for requests that export to the same format, if the result is at least as large as the original, the server returns the original bytes as is. This post covers how I still strip metadata from those original bytes."
translatedFrom: 2026-11-28T11:06:57.928Z
---

Re-encoding a file that is already well compressed can produce a result larger than the original. A compression tool handing back a bigger file is odd, so for requests that export to the same format, if the result is at least as large as the original, the server returns the original bytes as is.

## Returning the original keeps the metadata

The problem is the strip-metadata option. It's on by default both in the UI's initial state and on the server, so returning the original as is sends out information like EXIF that the user asked to remove. But using the re-encoded result to remove it sends out a larger file.

So I wrote a function that cuts only the metadata sections out of the original bytes. Trimmed down, the branch in the compression route after the move to our own server looks like this.

```ts
const returnOriginal = outputMime === mimeType && output.length >= originalSize;

if (returnOriginal) {
  final =
    stripMetadata && hasPrivateMetadata
      ? (await stripOriginalMetadata(input, metadata)) ?? output
      : input;
}
```

`hasPrivateMetadata` checks whether the info sharp read contains any of EXIF, XMP, or IPTC. Requests that change the format can't return the original, so they drop out at the first condition.

## Filtering out byte ranges only

A JPEG is a sequence of segments separated by markers. EXIF and XMP live in APP1 segments and IPTC in APP13, so the function walks the segments from the front and copies everything except the metadata ones. The image data (the scan) is neither read nor modified; it's copied over as is.

```ts
const isMetadata =
  (marker >= 0xe1 && marker <= 0xef && !isIcc && !isAdobe) || marker === 0xfe;

if (!isMetadata) parts.push(segment);
```

JFIF (APP0), the ICC color profile, and Adobe color info are kept. Data appended after the end-of-image marker (EOI) is discarded. According to a code comment, that's because a thumbnail or gain map attached there can carry its own EXIF.

For PNG it removes the `eXIf`, `tEXt`, `zTXt`, `iTXt`, and `tIME` chunks, and for WebP the EXIF and XMP chunks. For WebP it also clears the corresponding flags in the header.

## Orientation has to stay

On the re-encoding path, sharp's `rotate()` applies the EXIF orientation to the pixels. The path that uses the original bytes doesn't rotate pixels, so removing the orientation tag too would leave the photo lying on its side.

So when the orientation value is greater than 1, the function writes a new minimal EXIF block containing only the orientation tag. For JPEG it goes in as an APP1 segment; for PNG as an `eXIf` chunk before the first `IDAT`. For PNG, this block's CRC is computed by hand as well.

## What I actually ran

There are no automated tests, so I ran it once with images I made myself. I took a 320x200 JPEG filled with noise, added 234 bytes of EXIF containing copyright and author strings, and passed it through the function.

With orientation 1, the EXIF went to 0 bytes and the file shrank from 46,047 to 45,809 bytes. With orientation 6, only a 32-byte orientation block remained and the file was 45,845 bytes. In both cases the copyright and author strings were gone, the width and height were unchanged, and the decoded pixel arrays were identical.

I ran one WebP under the same conditions. The 49,318-byte file became 49,076 bytes with orientation 1, and 49,110 bytes with orientation 6, keeping a 26-byte orientation block; the pixels were identical. AVIF isn't handled by this function, so it returned `null`.

That check is just two synthetic images. I have no basis yet to say the same results hold for real camera files or files produced by various encoders.

## What this approach doesn't guarantee

The gain is a path where the result never gets larger than the original and the original pixels stay untouched. The stripped result is read back with sharp to confirm the width and height match and that XMP and IPTC are gone; if anything is off, it's thrown away.

This check doesn't look at EXIF and doesn't compare whether the pixels are the same. The pixel comparison above was a one-off check and isn't in the code.

I gave up two things. One is coverage. It only handles JPEG, PNG, and WebP, not AVIF or GIF.

The other is the burden of maintaining a hand-written parser. Segment length calculations, chunk order, and CRCs all have to be gotten right by hand.

"The result never gets larger" doesn't hold in every case either. If the function returns `null`, the code falls back to the re-encoded result, which is at least as large as the original, so a file bigger than the original can go out.

Per the code path, that's what happens when a format it doesn't support, like AVIF, has metadata. I haven't checked whether such a file has actually come through.

---

*This post was originally published on Velog on 2026-11-05. Original (Korean): [압축했더니 더 커졌을 때, 원본을 돌려주는 이유](https://velog.io/@du-log/original-bytes-strip-metadata)*
