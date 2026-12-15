---
title: "From a map menu suggested under a domain question to embedding-based related questions"
description: "The two related questions under each chatbot answer were picked by character overlap, and many pairs made no sense. I tried fixing the scoring twice and failed, then settled on precomputing…"
translatedFrom: 2026-12-03
source: obsidian
---

When the chatbot answers from a document, it adds two "related question" buttons under the card. I printed what each document recommended, and under "Do I have to buy a domain?" it showed "Creating a map (directions) menu" and "Editing design blocks". I tried fixing the scoring twice, and both attempts failed.

> **Summary**
> Problem: Related questions were picked by two-character overlap, so documents on different topics were often paired.
> Fix: Embed each document's title, keywords, and body, precompute the two closest documents, and commit that result file to the repository.
> Result: Odd pairs I could spot by eye went from roughly half of the documents to 6 to 8 out of 64 (64 documents at the time of writing, my own judgment).

## How related questions were picked

The suggestion function was originally built for the admin screen, to find "existing answers similar to this unmatched question". It splits text into two-character pieces, counts shared pieces, and gives less weight to pieces that appear in many documents. The widget reused it as-is to pick two related questions.

The problem was that pieces like "있나요" (is there), "만들기" (create), and "이미지" (image) overlap regardless of topic. And it always filled two slots no matter how low the score was. Under "Can I get the skin images separately?" it showed "Naver Shopping EP (product info file)".

## Two attempts to fix the scoring

The first attempt was to recommend only within the same category (usage guide, FAQ, feature guide, and so on). When I printed the scores, the good pairs actually crossed categories. "How to connect a domain" (usage guide) and "Do I have to buy SSL?" (FAQ) are the typical example. So I dropped it.

The second attempt was a minimum score. Most odd pairs scored 0.5 from a single common piece, so I set the cutoff at 0.55. The result was mixed.

| After adding a 0.55 cutoff | Examples |
| --- | --- |
| Good pairs lost | Issuing coupons → member levels, stock management → order check, travel product menu → shop menu |
| Odd pairs kept | Registering popups → can't log in, skin images → Naver Shopping EP |

I also stepped into a trap along the way. This function computes the weight of "common pieces" within the set of documents it receives. So if you filter candidates before passing them in, the scores themselves change. I changed it to score against all documents first and filter afterward.

In the end I kept only one thing from the scoring approach. Documents introducing sister sites and documents about the company's own services no longer recommend each other. That removed a few odd pairs at no cost.

## Embeddings could not tell topics apart from titles alone

I looked at how other chatbots pick related items. Most either have people specify them by hand or use semantic vectors (embeddings) to pick items with close meaning. Manual lists go stale every time a new FAQ is added from the admin screen, so I tried embeddings first.

At first I embedded only document titles. Similarity to "How to connect a domain" came out as 0.603 for the SSL document and 0.609 for the coupon document. The coupon one came out closer. When I embedded the title, keywords, and body together, the results changed.

| Question | Character overlap | Embedding (title + keywords + body) |
| --- | --- | --- |
| Do I have to buy a domain? | Map menu / editing design blocks | How to connect a domain / why do I have to pay |
| Issuing coupons | Member levels / shop settings | Shop settings / extra payment items |
| Payment gateway (PG) integration | Can't log in / webmail | Shop features / mail-order business registration |
| Stock and sold-out management | Member management / order check | Order check / shop settings |

The table is from one run over the 64 documents at the time of writing. Whether a pair is good or bad is my own judgment from reading the list.

## The real decision was when to compute it

Embeddings are an external API, so when you compute them changes how far failures and secrets reach. I compared three options.

| When to compute | Upside | Downside |
| --- | --- | --- |
| Run a command and commit the result file | Build and deploy need no key, and an API outage does not block deploys | New documents use character overlap until the command is rerun |
| CI recomputes and commits on every merge | Fully automatic | The key goes into CI secrets and a bot makes commits |
| Compute during the image build on the deploy server | No result file in the repository | The key goes into the build, and failure handling gets complicated |

I picked the first one. The result is a small JSON file with two related document ids per document id. The widget uses that list first and fills any gap with character overlap. Below is an example of the same flow.

```diff
  // Example: use the precomputed suggestions first, fill the rest by character overlap score
- function related(item, items) {
-   return rankByOverlap(item, items).slice(0, 2);
- }
+ function related(item, items, precomputed = []) {
+   const allowed = (x) => x.id !== item.id && x.site === item.site;
+   // Precomputed list first; skip ids that no longer exist
+   const first = precomputed
+     .map((id) => items.find((x) => x.id === id))
+     .filter((x) => x && allowed(x));
+   // If short, score against all documents, then filter and fill
+   const fill = rankByOverlap(item, items)
+     .filter((x) => allowed(x) && !first.includes(x));
+   return [...first, ...fill].slice(0, 2);
+ }
```

If a document is deleted or its id changes, the result file keeps an id that no longer exists. The screen skips it, and a unit test checks that every id in the list is an existing document, so CI tells you to rerun the command. I also ran the generator twice in a row to confirm the output was identical and that it passed the repository's format check as-is.

## What I gained and what remains

The gain is better suggestions without extra upkeep. But the result file does not follow document changes on its own. When an admin deletes or renames a document, I run `npm run related` on the exported repository files to recompute. That is still true after the admin screen gained document create and delete. The export commits the DB to repository files every night, and the related-question recompute runs as a developer command on those files. I also switched the admin screen's "similar existing answers" suggestions to embeddings using the same document vectors, and on failure it falls back to character overlap for 5 minutes.

There were trade-offs too. New FAQs made in the admin use character overlap until the command is rerun, and there is one more dependency on an external API. 6 to 8 odd pairs remain. In admin suggestions, for a short question like "How do I change the homepage address to my own?", the domain connection document did not make the top 3. I see this as a limit of comparing short questions and long documents the same way, and I plan to tune it with production data.

The next post covers splitting unmatched questions the AI already answered for visitors into their own tab in the admin inbox.
