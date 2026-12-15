---
title: "Does a chatbot with 64 documents need RAG? I measured it with the same 29 questions"
description: "I compared two ways of grounding the AI that answers unmatched questions: putting all 64 documents in the prompt, and RAG, which puts in only the documents closest to the question. The firs…"
translatedFrom: 2026-12-04
source: obsidian
---

Questions that the keyword matcher cannot answer go to an AI. Until now, I put all 64 answer documents into the system prompt. Someone said RAG, which is widely used these days, looked better, and before switching I decided to measure both approaches with the same questions. The first grading result turned out to be wrong.

> **Summary**
> Problem: There was no evidence for whether putting in all documents or RAG (putting in only the closest documents) was better.
> Fix: I blind-graded both approaches on 29 questions the keyword matcher cannot find, threw out the first result because its grading criteria were wrong, and measured again.
> Result: Quality was about the same (29 vs 28 correct), and input tokens dropped from about 11,100 to 2,000 per question (top 5). Top 5 missed a domain question, so I chose 8.

## With few documents, putting in all of them worked

This chatbot answers common questions in the browser first, by keyword. Only questions the keywords cannot find go through the server to the AI, and as grounding the server sent all 64 documents plus pricing and contact data. The system prompt combining document bodies, pricing, and contact data was 22,079 characters and 45,166 bytes in UTF-8 (about 44KB). Counting characters, about 22,000 is the fair figure.

RAG picks only a few documents close in meaning to the question. Sending less makes it cheaper, but if the pick is wrong, the document the answer needs is simply missing. With only 64 documents, sending everything could actually be more accurate, so I decided to measure instead of guessing.

## First, deciding what to measure with

I could not use the existing 94 test questions as they were to measure AI answers. 87 of the 94 are answered by keyword matching, so they never reach the AI. The remaining 7 are questions that should get no answer, so they have to end as unmatched. So I used the 87 only to measure whether the right document is picked (retrieval). For the answer-generation comparison I wrote new questions in wording the keywords would likely miss, ran them through the matching function, and kept only the ones it really could not find.

| Set | Count | What I measured |
| --- | --- | --- |
| Questions with an answer in the material | 25 | Whether the right document was picked, whether the answer was correct |
| Questions with no answer in the material | 4 | Whether it says it does not know instead of making something up |
| Existing test questions | 87 | Whether the right document was picked (no answers generated) |

I first checked whether the right document was in the top 3, 5 and 8 picked by embeddings.

| | Top 3 | Top 5 | Top 8 |
| --- | --- | --- | --- |
| 25 new questions | 24 | 24 | 25 |
| 87 existing test questions | 84 | 85 | 85 |

The one question missed at top 5 was "How do I change my homepage address to my own?". The right document was "How to connect a domain", but the embeddings picked documents like "Changing the site name" and "Making one more homepage". The question did not contain the word "domain".

## I threw out the first grading

I got answers to the 29 questions with both approaches (all documents, top 5) and had the same model grade them blind. The order of the two answers was shuffled randomly per question. The result said 15 correct for all documents and 19 for RAG.

On numbers alone RAG looked better, but reading the grading reasons showed two problems.

- I had given the grader only the one right document, so it marked down real prices from the pricing table and the real email from the contact data as "unsupported". They were facts from other material.
- In some cases it wrote "B is relatively better" and then picked A. The reason and the verdict contradicted each other.

So I threw out this result and redid only the grading. This time I gave the grader all the material and changed the rule to "wrong if the fact is nowhere in the material". I had it list each answer's problems first and give the verdict after.

## Measured again, quality was the same and tokens dropped

| Top 5 | All documents | RAG |
| --- | --- | --- |
| Correct answers (of 29) | 29 | 28 |
| Better answer | 2 | 1 (the other 26 about the same) |
| Median input tokens | 11,131 | 2,025 |
| Median response time | 3.3 s | 3.0 s |

These come from one local run against the real gateway. The RAG response time does not include the time to embed the question.

The one RAG got wrong was the question whose document it had missed above. It answered that "the specific steps are not confirmed in the material". For the same question, the all-documents approach walked through the connection steps in order. RAG's weakness, a wrong pick makes the whole answer wrong, showed up exactly.

## Going with RAG, and sending 8 documents

I went with RAG after seeing the numbers. The quality difference was one question, and input tokens were about one fifth. But top 5 missed a question like the domain one, which will come in often. So I raised it to 8. With these questions, 8 missed no documents.

The answer still has to go out when embedding fails, so in that case it sends all documents as before. After a failure it does not call the embedding API for 5 minutes. As an example, it looks like this.

```ts
// Example: send only the 8 documents closest to the question; if embedding fails, send all documents for 5 minutes
const TOP_K = 8;
const RETRY_MS = 5 * 60 * 1000;

function makeAsk(docs: Doc[], embed: Embed, chat: Chat) {
  const fullPrompt = promptFrom(docs);
  // build document vectors at server start; if that fails, build them again on the next question
  let docVectors: Promise<number[][]> | null = null;
  const loadVectors = () =>
    (docVectors ??= embed(docs.map((d) => d.text)).catch((err) => {
      docVectors = null;
      throw err;
    }));
  loadVectors().catch(() => {});
  let pausedUntil = 0;

  async function pickPrompt(question: string) {
    if (Date.now() < pausedUntil) return fullPrompt;
    try {
      const vectors = await loadVectors();
      const [q] = await embed([question]);
      const near = docs
        .map((doc, i) => ({ doc, score: cosine(q, vectors[i]) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP_K)
        .map((x) => x.doc);
      return promptFrom(near);
    } catch {
      pausedUntil = Date.now() + RETRY_MS; // on failure, use all documents for 5 minutes
      return fullPrompt;
    }
  }

  return async (question: string) => chat(await pickPrompt(question), question);
}
```

After the change I asked the local server again, and "How do I change my homepage address to my own?", the question it had missed, was answered with the domain connection steps.

## What I gained and what I gave up

What I gained is input tokens. At top 5 they went from about 11,100 to 2,000 per question. I did not measure tokens separately for 8.

I gave up three things.

- Response time went up a little. Each question now calls the embedding API once more, and a few questions I asked locally after the change took between 3.1 and 4.7 seconds.
- The first question right after the server starts took 8.3 seconds, because the 64 documents were embedded at that moment. I made the server build the document vectors at startup, which brought it down to 4.4 seconds.
- There is now a risk that a wrong pick makes the answer wrong. Raising it to 8 prevented that for these questions, but I wrote the 29 questions myself, so I do not know yet whether that holds for real visitor questions.

The grading has limits too. The same model that wrote the answers graded them, and I ran it only once. The second grading came out quite generous at 29 and 28 of 29, so it may have missed small errors. Once it is in production, I plan to check again with real unmatched questions whether it picks documents well.
