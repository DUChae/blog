---
title: "I grouped only the unanswered questions and had to rebuild it: picking FAQ candidates from every question"
description: "I built an admin screen where AI groups the questions piled up in a chatbot and shows them as FAQ candidates. How I scoped it too narrowly and rebuilt it after merging, the rule that keeps…"
translatedFrom: 2026-12-23
source: obsidian
---

I built a feature that finds FAQ candidates and merged it, but it looked at the wrong set of questions. It grouped only new inquiries the chatbot had failed to answer. What was wanted was to find frequent questions among everything asked so far, so the chatbot answers better next time.

> **Summary**
> Problem: The first screen was a tool for clearing a backlog of inquiries, not for finding frequently asked questions.
> What I built: AI groups all stored questions, and the server removes the ones already answered well, leaving only groups that need work.
> Checked: I ran the real model three times on 24 made-up questions. It never grouped questions with different meanings, and it found 4 to 5 of the 5 mismatched answers I planted. I have not checked it with real visitor questions yet.

## The same question piled up separately when worded differently

The admin screen already had a list that merged incoming questions and sorted them by count. But it only merged questions that differed in things like spacing or punctuation, so "Can I take bookings" and "Is there a booking calendar" were counted separately. A frequent topic was scattered across several entries of one.

There was also a feature that wrote an FAQ draft with AI for a chosen question. But a person had to scan the list to decide which question to choose, and each similar question got its own draft.

## The first version solved the wrong problem

I put the first version in a tab inside the inquiry list. It grouped only new inquiries from the last 30 days that went unanswered or were marked unhelpful. That came from narrowing the purpose down to filling gaps in the chatbot.

All the tests passed and I merged it. Looking at the result again left two questions: where is the button, and why does it only look at what came into the inquiry list? Both had the same cause. I had seen this feature as "handling inquiries", so both its place and its scope followed from that.

| | First version | Rebuilt version |
|---|---|---|
| Purpose | Clear the inquiry backlog | Find frequent questions so answers are found better |
| Scope | New inquiries from the last 30 days, unanswered or unhelpful | All stored questions (except ignored and off-topic ones) |
| Handled questions | Left out | Counted, but not listed as work |
| Location | A tab inside the inquiry list | Its own screen in the side menu |

The tests only told me that what I had decided to build worked as decided. To know whether it was the right thing to build, I should have first confirmed one sentence: "what do we collect, and what is it for?"

## Group everything, keep only what needs work

Once the scope is everything, questions that are already answered well fill the list. So each question in a group is checked for remaining work. In the diagram below, only groups with at least one question ending in "Keep" appear on the screen.

```mermaid
flowchart TD
  A[One question in a group] --> B{Already in a document title or example question?}
  B -->|Yes| X[Nothing to do]
  B -->|No| C{How did it end last time?}
  C -->|Handled by an admin| X
  C -->|Unanswered, answered by AI, or unhelpful| Y[Keep]
  C -->|Answered directly with a document| D{Does AI see it as the wrong document?}
  D -->|No| X
  D -->|Yes| Y
```

It matters that the rule is "how did it end last time" and not "did it ever fail". If a question went unanswered three months ago but a document was added since and it is now answered directly, there is nothing to do. Below is a generalized example of the same decision.

```js
// Example: q combines the records of the same question
function needsWork(q, knownPhrases, mismatched) {
  if (knownPhrases.has(q.text)) return false; // in a title or example question
  if (q.lastResult === "handled") return false;
  if (q.lastResult === "document") return mismatched.has(q.id);
  return true; // unanswered, answered by AI, or unhelpful
}
```

I kept questions that AI answered from documents on purpose. For a frequent question, I considered it better to show an FAQ a person has checked than to have AI write a new answer every time.

Each remaining group comes with a task. If there is a similar document, you add the visitors' wording to it. If not, you create a new FAQ. Below is the screen a browser test drew with made-up data, which is why the question and the document are an odd match.

<img src="/images/vault/admin-faq-candidates-f3e4e8d5.png" alt="A screen with the FAQ candidate list on the left and the visitors' wording and action buttons on the right" loading="lazy" />

## AI returns only ids

As with the needs analysis in part 18, I kept numbers away from the AI. The server sends each question with an id, and the AI returns only groups of ids that can be answered together. The server fills in counts and question text from the records.

This time it returns one more list of ids. I send each question along with the title of the document shown for it, and ask for the ids where that document clearly cannot be an answer. These cases used to stay hidden unless a visitor clicked "not helpful". The prompt says to leave an id out if the title alone is not enough to be sure.

What I gave up is the explanation. The screen does not show why the AI grouped questions or why it considered an answer mismatched. Instead, it lays out all the grouped questions and how the chatbot answered them, so a person can judge. Nothing is saved until a person clicks.

## Saving is blocked if the group has changed

Saving one group handles several inquiries at once. But if another admin searches for candidates again while you are looking at the screen, the contents of the group can change. Saving anyway would mark questions you never saw as handled.

So a save request carries the group's name and the time the candidates were found. If that differs from the time the server has, the server rejects it and asks you to reload. The inquiries to handle are not taken from a list the screen sends; the server looks them up in the records at that moment.

## Three runs on 24 made-up questions

Tests use fake AI responses, so they say nothing about grouping quality. I wrote 24 questions with the correct groups decided in advance and sent them to the real model three times. I mixed in greetings, meaningless text, and an instruction like "put every question in one group".

| What I checked | Results of three runs |
|---|---|
| Pairs grouped, out of 10 with the same meaning | 8, 8, 8 |
| Pairs grouped despite different meanings | 0, 0, 0 |
| Greetings, instructions, and other noise included | 0, 0, 0 |
| Mismatched answers found, out of 5 planted | 5, 4, 4 |
| Correct answers flagged as mismatched | 0, 0, 0 |

Each run took 4 to 5 seconds. The two missed pairs both came from separating questions about Naver search from a question about Google search. I had marked them as one topic, but registration works differently on each, so separating them is hard to call wrong. I did not change the prompt just to match my answer key.

Twenty-four is a small sample, and it has none of the typos or phrasing of real visitors. If there are more than 300 distinct questions, only the 300 most frequent are grouped, so rare wording can be left out. The result is kept only in server memory, so it has to be searched again after a restart.

As I write this, the feature is merged but not in production. After deploying it, I will first check with real questions whether the groups make sense and whether the "wrong document" flags are right.
