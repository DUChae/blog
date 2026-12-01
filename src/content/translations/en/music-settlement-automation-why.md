---
title: "From one person spending days in Excel to a program: how a music settlement got automated"
description: "A music distributor's monthly YouTube settlement used to be one person downloading reports from the CMS and spending days processing them in Excel. This post covers why the client asked to…"
translatedFrom: 2026-12-01
source: obsidian
---

A music distributor's monthly YouTube settlement was one person's job. Every month they downloaded reports from the YouTube CMS and processed them in Excel, and building the settlement files took several days. The project started when the client asked for that process to be turned into a program.

> **Summary**
> Background: One person spent days processing CMS reports in Excel to build the monthly settlement files.
> Hard part: Processing and extracting the raw data from the API to fit the distributor's settlement format.
> Result: A local Windows program where you pick a month and go from raw downloads to the payout calculation in five steps.

## How it used to work

Settlement files are what the distributor hands to rights holders. They list ad revenue, subscription revenue, and Shorts revenue per track, and have to reflect deductions such as withholding tax on US revenue and performance royalties.

Before the program existed, this was done by processing reports downloaded from the CMS in Excel. One person handled it, and it took several days every month.

The files aren't small either. The neighboring-rights ad file for the October 2026 settlement was 1,043,687 rows when the program processed it (the deleted and remaining rows in the run log added together). An Excel sheet holds at most 1,048,576 rows, so that is nearly full.

## The hard part is fitting raw data to the settlement format

The program gets raw data from the YouTube Reporting API instead of the CMS screens. The hardest part was processing and extracting that raw API data to fit the distributor's settlement format.

Here is how the raw API data and the settlement format differ.

| Raw API data | What the settlement files need |
| --- | --- |
| Issued separately per report type (11 Reporting API types in this project) | 10 delivery files defined by the distributor |
| Daily files, with the Shorts usage report reaching several GB a month | Rows grouped by month |
| Different identifiers per report (Shorts usage has no Custom ID) | A Custom ID on every row to identify the track |
| USD amounts with varying decimal places per row | Unrounded post-deduction amounts plus won conversions |

The client provided the settlement rules as a document. Some column positions in the document didn't match the actual files, so columns are located by header name. Ambiguous points were interpreted one by one against the document, for example deleting only rows whose amount is exactly 0, and applying withholding tax only to US rows.

## What I built

The result is a local program that runs on the client's Windows PC. In a screen opened in the browser, you pick the month to settle and run five steps in order.

```mermaid
flowchart LR
  S1[1 Download daily raw data] --> S2[2 System-managed reports and asset metadata]
  S2 --> S3[3 Extract settlement files]
  S3 --> S4[4 Check and enter Custom IDs]
  S4 --> S5[5 Enter exchange rate and calculate payouts]
```

A step won't run until the previous ones are ready. Step 3 produces 10 delivery files and 1 summary file. Values the API can't fill, such as blank Custom IDs, are entered by a person in step 4, and step 5, the payout calculation, won't run while any blanks remain.

The person's job came down to picking the month, pressing through the steps, and checking only the values listed in step 4. I didn't measure how much processing time this saved, so I won't put a number on it.

## How it got here

Going by the git history, it progressed like this.

| Period | What was done |
| --- | --- |
| April 2026 | OAuth authentication, Reporting API job creation and report downloads |
| May 2026 | Extraction logic adjusted to match the client's existing report layout |
| July 2026 | A single runner that only takes a month, the publishing DSR file dropped from the delivery set, source values preferred for metadata |
| August 2026 | Shorts usage added, local GUI, fallback data removed |
| October 2026 | Custom IDs supplemented through the Content ID API, payout calculation split into steps 4 and 5 |
| November 2026 | Handling of English Custom IDs and auto-generated assets improved |

## What this series covers

Each post covers one problem I actually ran into along the way. The next post is about the Shorts usage report having no Custom ID, and filling it in by joining the asset report. The one after that is about why unrounded settlement amounts are calculated with BigInt decimals instead of the JavaScript `number`.
