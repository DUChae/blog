---
title: "A semantic search chatbot, but 64 documents had no example questions, so I filled them in and measured with 98 eval questions"
description: "Even after switching to hybrid search, most answer documents were compared only by their title and body. Before adding example questions, I measured a baseline on a copy of production conte…"
translatedFrom: 2026-12-14
source: obsidian
---

"Do we not need keywords anymore?" To answer that question, I opened all 83 production documents. In part 11, I made example questions the main input for search instead of keywords, but 64 documents had no example questions at all.

> Problem. 64 of 83 documents had none of the example questions that semantic search mainly relies on.
> Measurement. I measured before and after under the same conditions, using a copy of production content and 98 eval questions.
> Result. Rule A went from 86 to 89 correct, rule B from 93 to 95, with no new wrong answers.

## Most documents had no example questions

When a question comes in, this chatbot gives every document a semantic score. It compares the question with the document's title, body, and example questions. Example questions are written the way customers actually ask, so they tend to sit close to the question.

The 19 most recently created documents already had examples. But the 64 documents that existed before were compared only by title and body. A question like "how do i log in lol" had to rely on a title like "I forgot my ID or password, or I can't log in" and its body.

## I measured a baseline before filling them in

The production database is the source of the answers, so the repository files differ from production. I pulled all 83 production documents through the admin API, unpacked them as-is into a temporary folder, and pointed the measurement script at it. These were the conditions.

- 98 eval questions (95 with an expected document, 3 without)
- Keyword weight 0.3, and two pairs of thresholds for the top score and the gap between first and second (0.74 and 0.06, 0.60 and 0.05)
- Rule A looks only at the semantic score thresholds. Rule B answers with the keyword top match when rule A holds back and the keyword top match equals the semantic top match

I could not quickly confirm which pair of thresholds the production server uses, so I measured both.

## Two rules for writing the examples

An AI coding agent read each document's body and wrote 2 or 3 examples. I had it follow two rules.

First, no sentence identical to an eval question. If an eval question goes in as an example, that question is compared with an almost identical sentence and its score naturally goes up. That is not a better result, just memorizing the test. I checked for overlaps by comparing sentences with spaces and punctuation removed.

Second, borrow the phrasing of real unmatched questions piling up in the admin inbox. I added a few sentences customers actually wrote, like "what is this place?", "my homepage doesn't show up on the site", and "is the SSL certificate installed?", as examples for the matching documents.

## Two keyword traps I found

While filling in examples, I also looked at the keywords. A keyword matches only when it appears whole inside the question after spaces and punctuation are removed. When it matches, the score goes up by the keyword's length.

The first trap is a prefix that is too common. The company intro document had a keyword like "CompanyName is" (a made-up example). Then every question starting with the company name, like "CompanyName is refundable?", gives that document points. On the path where the widget answers with keywords alone because the server is unavailable, it beats a shorter, real keyword.

The second trap is keywords that differ only by spacing. "period extension" and "periodextension" become the same string once spaces are removed, so both match and the score is added twice. I kept only one of each such pair in 33 documents.

```ts
// Example: if a whole keyword appears in the question with spaces and punctuation removed, add its length
const clean = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

function keywordPoints(question: string, keywords: string[]): number {
  const q = clean(question);
  let score = 0;
  for (const k of keywords.map(clean)) if (k && q.includes(k)) score += k.length;
  return score;
}

// Two keywords that differ only by spacing become the same after cleaning, so the score is added twice
keywordPoints("배송 조회 어떻게 해요", ["배송 조회", "배송조회"]); // 8
keywordPoints("배송 조회 어떻게 해요", ["배송 조회"]); // 4
```

## The results after measuring again

I built a folder from the same copy with the examples for the 64 documents and the keyword cleanup applied, and measured with the same command.

| Condition | Before | After |
| --- | --- | --- |
| Rule A, 0.74 and 0.06 | 86 answered, 86 correct | 89 answered, 89 correct |
| Rule B, 0.74 and 0.06 | 93 answered, 93 correct | 95 answered, 95 correct |
| Rule A, 0.60 and 0.05 | 87 answered, 86 correct | 90 answered, 90 correct |

I measured on a copy of production documents, with 98 eval questions and the same embedding model. The one wrong answer at the lower thresholds disappeared, and rule B answered all 95 questions that have an expected document. In production, I saved each document through the admin API. The server reruns the eval questions on every save, and all 70 saves passed.

98 eval questions are not all production questions. I have not yet measured how much answers changed for real customer questions. I plan to look again once the weekly answer quality table on the dashboard and production labels build up. The examples were also written by AI. They may not match how people actually talk, so moving new inbox questions into examples has to remain a person's job.
