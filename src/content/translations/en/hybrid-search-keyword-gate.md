---
title: "One particle made it 4 points to 3: dropping the keyword gate for hybrid search"
description: "An admin added a new FAQ with seven example questions, yet the chatbot kept answering with an old page. Browser keyword matching picked the answer first, so semantic search never ran. This…"
translatedFrom: 2026-12-11
source: obsidian
---

A question came into the live chatbot: "Since when has Examweb been running?" (I changed the company name.) An admin had written a founding-date FAQ for it, with seven example questions, but the chatbot still answered with the company introduction page.

> Problem. An old page took the answer even though a new FAQ existed. The keyword "Examweb-eun" (4 points) beat "Examweb" (3 points).
> Fix. I removed keyword matching as the gate that decides the answer. The server now ranks pages by meaning score plus a small keyword score.
> Result. Of 87 test questions, 85 get the right page and 2 go to AI generation. It was just turned on in production, so there are no production numbers yet.

## With a keyword gate, example questions never get used

This chatbot picks an answer with keywords in the browser first. Each page has keywords, and the score is the total length of keywords that appear verbatim in the question. Only questions with no keyword match go to the server for semantic search (embeddings) and AI generation.

The company introduction page had the keyword "Examweb-eun" (the name plus a Korean topic particle), and the new FAQ had "Examweb". The question contained both, so 4 points beat 3 and the browser settled the answer. The seven example questions the admin carefully wrote were never even compared.

In this setup the admin has to manage point battles between keywords. The problem in part 10, where keywords steal another page's questions, has the same root. I judged that the admin's job had become too complicated and decided to change the structure.

## There were four options

| Method | What it does | Correct out of 87 test questions |
| --- | --- | --- |
| Keywords only (current) | Answer with the browser's top keyword match | 87 |
| Meaning only | Answer if the top semantic match passes the bar (0.74 or more, 0.06 or more ahead of second) | 57 |
| Hybrid A | Meaning score + keyword weight 0.3, same bar | 78 |
| Hybrid B | When A holds back, answer if the top keyword match is the same as the top hybrid match or is a menu | 85 |

These come from 94 test questions (87 with a correct answer) measured with one embedding model. The 0.74 and 0.06 bar came from earlier semantic search work, as the values that keep 95% precision when answering by meaning score alone. I tried weights from 0.05 to 0.3 and picked 0.3, which got the most right.

Keywords only looks best at 87, but the test questions were originally written to fit the keywords. That number leans toward keywords, and you have to read it that way. Even so, hybrid A missed 9 of those questions, which was hard to accept as is.

## I chose hybrid B

A always holds back when the bar is not met. So I added a rule: "if meaning is not confident but the top keyword match points to the same page, answer." It trusts the answer only when both signals point to it. A menu (an answer that shows a list of pages) has no semantic vector, so if keywords point to a menu, the bot answers with the menu. Below is a generalized example of the decision rule.

```ts
// Example: when meaning is not confident, answer only if the top keyword match points to the same page
function decide(ranked, keywordTop, minScore = 0.74, minGap = 0.06) {
  const [top, next] = ranked; // pages sorted by meaning score + keyword bonus
  if (!top) return null;
  if (top.score >= minScore && (!next || top.score - next.score >= minGap))
    return { doc: top.id, reason: "hybrid" };
  if (keywordTop?.isMenu) return { doc: keywordTop.id, reason: "menu" }; // menus have no semantic vector
  if (keywordTop?.id === top.id) return { doc: top.id, reason: "keyword" };
  return null; // holding back means AI generation
}
```

Here is the score. For each page, the meaning score is the highest cosine score against its title, body, and example questions. To that I add 0.3 times "total matched keyword length / question length" (capped at 1). However many keywords overlap, the bonus never exceeds 0.3.

The original case, "Since when has Examweb been running?", went to the new FAQ under both A and B. The example questions raised its meaning score, so a one-point keyword gap could not flip the ranking.

## What I gained and gave up

Admins now manage example questions instead of keywords. On the new FAQ screen, keywords are folded under "Advanced", and AI drafts no longer generate keywords. If the widget cannot reach the server, it answers with browser keywords as before, so keywords remain only as a fallback.

I gave things up too. First, I changed a privacy principle. Before, questions answered in the browser were never sent to the server. Now every typed question is sent to the server (after masking). The principle changed from "do not send" to "do not store questions answered with a page", and page answers leave only daily counts and records without the question.

Each question adds one embedding call. On a local server, with 10 page titles, the average response time was about 0.41 seconds (rule A, including the round trip to the embedding gateway). Before, a keyword answer appeared almost instantly.

Of the 87 questions keywords used to answer, 2 now go to AI generation instead of a page. This measurement did not grade the generated answers. In a separate check with 11 reworded questions and 5 questions with no correct answer, B answered one more than A, and that one was a wrong answer that went to the pricing menu. That is the cost of a rule that trusts keywords when they point to a menu. Once "right/wrong" judgments pile up in production, I plan to revisit the weight and the bar.
