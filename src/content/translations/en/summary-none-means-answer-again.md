---
title: "I asked how to buy a domain and got how to connect one: using the summarizer's 'none' instead of throwing it away"
description: "Our chatbot showed the document search picked even when it did not answer the question. The AI writing the one-line summary was already saying 'none', and the code was discarding it. This i…"
translatedFrom: 2026-12-22
source: obsidian
---

Asking the chatbot how to buy a domain brought up the document on how to connect one. A purchase button was attached, but the text was the steps for connecting a domain you already own. This work started from the feeling that the button was there but the answer itself was poor.

> **Summary in 3 lines**
> Problem: The chatbot showed the document search picked even when it did not answer the question.
> Fix: I stopped discarding the "none" that the one-line summary AI was returning, and only in that case the bot writes a new answer from the 8 closest documents.
> Result: In a test asking how to buy a domain against the connection document, "none" verdicts went from 8 out of 24 to 24 (local, real AI, 3 questions 8 times each). This case is also an example in the prompt, so it does not mean the same holds for other documents.

## I asked about buying and got connecting

When a question arrives, the server scores every document. If the top one stands out, the AI does not write a new answer and the bot shows that document. The text was written by a person, so there is little room for making things up.

This time two things overlapped. First, there was no document on how to buy a domain. But there was one on the nearby topic of connecting a domain, so search picked it. That document also had a line saying "if you have no domain, you can buy one" and a purchase button.

A score says how close a document is to the question. It does not say whether the document is the answer. Buying and connecting are close in meaning, but neither answers the other.

## The code was discarding the signal that it was not an answer

Writing the missing document solves this one question. I did add 8 missing documents. But the same thing would happen again for any other question without a document.

Following the code, I found the clue was already there. Above each document answer sits a one-line summary written by AI. Its prompt had a rule to write only "없음" (none) instead of a summary when the document cannot answer the question. The AI was reading the document and the question together and judging whether it was an answer.

The code, however, treated "none" exactly like a timeout or an error. In all three cases it dropped the summary and showed just the document. The verdict "this is not an answer" turned into "no summary" and disappeared.

## Write a new answer only on "none"

I split the summary function's return value into three. Below is a generalized example with the same structure.

```js
// Example: tell "not an answer" apart from "unknown"
async function summarize(doc, question) {
  const raw = await askModel(SUMMARY_PROMPT, { doc, question }).catch(() => null);
  if (raw === null) return { kind: "unknown" }; // timeout, error
  const text = raw.trim();
  if (text === "없음") return { kind: "notAnswer" };
  if (!passesChecks(text, doc)) return { kind: "unknown" }; // e.g. numbers not in the document
  return { kind: "summary", text };
}
```

Only on "not an answer" does the server pass the 8 closest documents, including the picked one, to the AI for a new answer. On "unknown" it shows the document as before. If the new answer fails or the usage limit is reached, it also falls back to the document.

In the diagram below, the only new path is the one leaving on "none".

```mermaid
flowchart TD
  A[Question] --> B[Pick one document by score]
  B --> C{One-line summary AI}
  C -->|summary| D[Summary and document]
  C -->|error, timeout, failed check| E[Document only]
  C -->|none| F[New answer from the 8 closest documents]
  F -->|failure or over limit| E
```

A separate AI call just for the verdict is another option. That would add one call to every document answer. The existing summary call was already making the verdict, so I used it as is.

In return, the summary timeout now carries more weight. Before, a cutoff only lost one line of summary. Now it loses the verdict too. Across 40 summaries the median was 2.7 seconds, and 7 went over the 4 second limit I had. So I raised it to 6 seconds.

## After adding rules, the verdict dropped to 0

After deploying this, I asked on the real site, "Tell me both how to buy a domain and what a website costs to build." The purchase document came up, and the summary said the build cost was "not provided". The build cost is in our pricing data, so that was wrong. The AI saw one document and said it was not there, but a visitor reads it as the whole chatbot not having it.

So I made a document that answers only part of what was asked count as "none" too, and told the AI not to write that something is missing from the material. The coding agent working on this added a matching rule as well. If one thing was asked and only small details are missing, accept the document as an answer. It was meant to keep good documents from being thrown away.

While reviewing the work, I ran 6 pairs of a question and a document that does not answer it. Five were filtered, but the pair of the buying question and the connection document got through. So I asked about just that document, 3 questions 8 times each.

| Rules | "None" out of 24 buying questions against the connection document |
|---|---:|
| Rules as first deployed | 8 |
| After adding the three rules above together | 0 |
| After also adding a rule that filters documents only saying it is possible | 24 |

I measured this locally with the real AI. The questions were 3 rewordings of sentences like "How do I buy a domain?"

I did not measure the three separately, so I cannot say for certain which rule caused it. Because of the rule accepting missing details, the AI seems to have taken the single line "you can buy one" as the answer and treated the method as a small detail. In 19 of the 24 runs it produced a summary like "you can buy a domain", and 5 gave neither a usable summary nor "none". So I refined that rule and added one more. Below is an example rewritten for an imaginary chatbot that handles refunds.

```diff
- Accept a document as an answer if only small details are missing.
+ If refunds were asked about and the document covers refunds, accept it even with small details missing.
+ If "how to get a refund" was asked and the document only says "refunds are available", it is not an answer.
```

The 24 in the last row needs careful reading. The real prompt includes this very buying case as an example. So it means this case is fixed, not that every other document will always be filtered.

What I looked at more closely in the table was the first row. The rules as first deployed also got only 8 out of 24. Before deploying, all 6 pairs of non-answering documents came back "none" and I counted that as a pass, but I had asked each only once.

## Filtering while leaving the right documents alone

A stricter filter can also throw away the right documents. So I ran 35 test questions with a clear meaning alongside it.

| What I checked | Before | After |
|---|---:|---:|
| Questions that got the right document (of 35) | 35 | 35 |
| Wrong "none" among them | 0 | 0 |
| Questions that showed a summary | 24 | 23 |
| Of 4 questions asking two things, both answered | 0 | 4 |

"Before" here means the rules as first deployed, and each was run once locally with the real AI. As seen above, values from a single run can shift a little when measured again. One of the 4 questions asking two things also has the same content as an example in the prompt.

Summaries that say something is absent, like "not provided", are also dropped once more in code. They stay only when the source text says the same thing. The AI does not always follow what a prompt asks.

What I gave up is time. The new path waits for the summary and then generates on top of it. Across 8 sequential local runs, document answers took 3.6 to 4.9 seconds and newly written ones 5.4 to 8.6 seconds. Questions asking two things took around 10 seconds, and the next post covers how I cut that down.

The fixed rules are live in production too, and I confirmed that the domain and build cost question that went wrong now gets both answers. I have not yet measured how much gets filtered on real visitor questions. What exposed the problem this time was not the test that asked 6 different pairs once each, but the one that asked the single most confusing pair many times.
