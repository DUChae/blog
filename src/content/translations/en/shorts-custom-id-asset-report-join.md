---
title: "Shorts usage data has no Custom ID, so I filled it in from the asset report"
description: "YouTube Shorts usage data has no Custom ID column to identify each track. I joined the month-end asset report on Asset ID and looked up only the remaining assets through the Content ID API,…"
translatedFrom: 2026-10-13
source: obsidian
---

I build monthly settlement files for a music distributor from the YouTube Reporting API. The ad and subscription revenue files come with a Custom ID on every track, so they were ready to use. When I opened the source report to build the Shorts usage file, though, there was no Custom ID column at all.

> **Summary**
> Problem: The report that holds Shorts usage has only an Asset ID, not the Custom ID the distributor uses to identify tracks.
> Fix: Join the same month's asset report on Asset ID, and look up only the assets still blank through the Content ID API.
> Result: Of 5,089 Shorts assets in September 2026, 5,088 were filled from the asset report and 1 from the API, leaving zero blanks (counted directly from local September data).

## Where Shorts usage lives and what is missing

Shorts usage is in the daily `content_owner_asset_combined_a3` report. Rows with a playback location (`playback_location_type`) of `10` are Shorts. These are the report's columns.

```text
date,channel_id,video_id,asset_id,claimed_status,uploader_type,...,
country_code,playback_location_type,...,views,engaged_views,watch_time_minutes,...
```

It has `asset_id`, `video_id`, and `engaged_views`, but no `custom_id`. The distributor splits Shorts revenue by each track's share of Engaged Views, so without a Custom ID to identify the track, the distribution file can't be handed over.

The Asset ID is a number YouTube assigns. The Custom ID is the value the distributor registers as its own track code. The receiving side matches its own ledger by Custom ID.

## The options

There were three ways to do it.

| Option | Upside | Catch |
| --- | --- | --- |
| Have someone enter Custom IDs by hand | No code needed | Over 5,000 assets as of September |
| Look up every asset through the Content ID API | The latest value at that moment | 50 per request, needs an extra OAuth scope |
| Join the monthly asset report (`content_owner_asset_a3`) on Asset ID | Already downloaded, so no extra calls | Values as of when the report was generated |

The asset report has the `asset_id`, `custom_id`, title, and ISRC of every asset the distributor registered. The settlement package was already downloading this file.

## Join by default, API only for what's left

The current structure uses the asset report first and fills only the assets without a Custom ID there from the Content ID API results. Below is a shortened version of the real code.

```ts
// Only assets with no Custom ID in the a3 snapshot are filled from the same month's Content ID API lookups.
for (const assetId of lookedUpAssetIds) {
  const existing = this.metadataMap.get(assetId) ?? normalizeMetadata({ assetId });
  if (existing.customId) continue; // keep the asset report value if there is one
  const customId = contentIdCustomIds.get(assetId);
  if (!customId) continue;
  this.metadataMap.set(assetId, { ...existing, customId });
}
```

The API lookup targets are narrowed from the start too. The lookup script collects only assets that appear in Shorts rows (`playback_location_type === "10"`) or revenue reports and whose Custom ID couldn't be settled from the asset report. It requests them in batches of 50, and if a batch is rejected with a 400 or 404, it asks again asset by asset and marks only the offending asset as `not_found`.

Here is the flow.

```mermaid
flowchart LR
  A[Daily combined report<br/>playback_location_type=10] --> B[Aggregate by Asset ID x country x video]
  C[Monthly asset report] --> D{Has Custom ID?}
  B --> D
  D -- Yes --> E[Shorts usage file]
  D -- No --> F[Content ID API lookup results]
  F --> E
```

Some values are left blank on purpose. If one composition has several share Custom IDs registered, the metadata alone can't tell which one is right. Those compositions get a blank Custom ID and go to a list for a person to check. In the October run log, 284 compositions were blanked this way.

## A misclassification that came out of the join

The join surfaced a real bug. In the September Shorts file, the Category column said `Publishing` for 1,368 assets, but on checking, every one of them was a general CMS sound recording (according to my work notes from that time).

The cause was our code. The publishing-side asset report also lists the recording a composition appears in, as `sr_asset_id`. When reading those rows, the code overwrote assets already classified as neighboring rights with `Publishing`.

```diff
  private recordAsset(assetId, row, category, profile) {
+   // A recording (sr_asset_id) in the publishing CMS metadata is the general CMS recording the composition is in, so don't overwrite a classification already confirmed.
+   const existingCategory = this.metadataMap.get(assetId)?.sourceCategory;
+   if (profile === "publishingRecording" && existingCategory) category = existingCategory;
```

After the fix I regenerated the September Shorts file, and all 1,368 tracks changed to `Neighboring`. The other five settlement files were byte-for-byte identical (also according to my notes from that time). The Shorts distribution was separately defined to divide by the Engaged Views of all rows regardless of Category.

## What I got and what I gave up

I recounted using the September data I have locally.

| Item | Value |
| --- | --- |
| Shorts assets | 5,089 |
| Custom ID from the asset report | 5,088 |
| Not in the asset report, from the API | 1 |
| Blank Custom IDs after the join | 0 |

Measurement: I checked the Asset IDs in the raw September 2026 `shorts_video_usage_detail` file (134,446 rows) against the September asset report and the Content ID lookup result file.

There are costs. The asset report used for settlement is a snapshot from the last day of the month, so a Custom ID changed in the CMS after that isn't reflected in that month's settlement. Using the Content ID API meant adding the `youtubepartner` scope to OAuth. If a saved token lacks that scope, the program asks you to sign in again.

And a join can't create a value that doesn't exist. If the Custom ID is blank in both the asset report and the API, it was never registered in the CMS. Those assets go to a list for a person to fill in at settlement step 4, and step 5, the payout calculation, won't run while any blanks remain.

Later, I got an answer from YouTube on this issue. It said to join the asset report using the Asset ID in the Shorts data. That was the approach I was already using, so nothing changed.

The next post covers why the payout calculation on these rows uses BigInt decimals instead of the JavaScript `number`.
