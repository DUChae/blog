---
title: "Questions the AI already answered kept piling up for admins: splitting them with a grounding marker and a needs-check marker"
description: "When keyword matching fails, the AI answers, but the admin inbox mixed questions the AI answered well with questions that had no source material at all. I had the AI leave a grounding marke…"
translatedFrom: 2026-12-03
source: obsidian
---

When the chatbot can't find a document by keyword, it asks the AI through the server. The AI answers using only public material. But when I opened the admin inbox, every "question not found by keyword" was piled into the same list. Questions the AI answered cleanly from the material were mixed with questions where the AI said "this can't be confirmed from the material". Admins had to open both kinds one by one.

> **Summary**
> Problem: Questions the AI answered from the material and questions with no material were mixed in the admin inbox.
> Fix: The AI leaves a grounding marker at the end of its answer, and a per-question ref links the unmatched record to the AI answer so the tabs can be split. For questions with no material, the AI draft leaves `[확인 필요: …]` (needs check) markers, and nothing saves until they are all fixed.
> Result: Questions answered from the material move to the "AI answered" tab and drop out of the waiting count. In 4 live calls, the model followed the marker rule every time.

## What was piling up in the inbox

Here is the flow up to the previous post. When a visitor's question matches no document, the widget does two things.

1. It sends an unmatched record to the server. The admin inbox reads these records.
2. It asks the AI with the same question. That answer goes into a separate record.

There was no key linking the two records. So the admin screen could not know "what the AI said to this question", and it had no choice but to show every unmatched question as new. Linking by question text was possible, but when several visitors send the same sentence, the wrong answer gets attached.

## Decision one: have the AI mark its own grounding

The server needs to know whether the AI "answered from the material" to split the tabs. I considered scanning the answer for phrases like "can't be confirmed", but a slight change in wording would slip through. So I added one rule to the system prompt.

```text
Example: rule added to the system prompt
- 마지막 줄에는 표시 하나만 둔다.
  질문의 핵심에 자료로 답했으면 [근거:있음],
  자료로 확인할 수 없는 부분이 하나라도 있거나 답하지 못했으면 [근거:없음].
```

(The last line of the answer holds a single marker: `[근거:있음]` (grounded) if the core of the question was answered from the material, `[근거:없음]` (not grounded) if any part couldn't be confirmed or no answer was given.)

The server treats an answer as grounded only when the last line is exactly `[근거:있음]`. A missing marker or any other text counts as not grounded. If the model breaks the rule, the mistake falls on the side of sending the question to an admin. The markers are removed wherever they appear before the answer goes to the visitor.

```ts
// Example: decide grounding from the last-line marker, and remove the markers wherever they are
const YES = "[근거:있음]";
const NO = "[근거:없음]";

function readMarker(reply: string) {
  const last = reply.trimEnd().split("\n").at(-1)?.trim();
  const text = reply.split(YES).join("").split(NO).join("").trim();
  return { text, grounded: last === YES };
}
```

In 4 calls to the real gateway, the model put the marker on the last line all 4 times. The sample is small, so I considered the safe fallback for rule violations the more important part.

## Decision two: how to link the records

I compared two ways to link them.

| Approach | Upside | Downside |
| --- | --- | --- |
| The server writes the unmatched record as part of the single AI answer request | One request instead of two | Without an AI key that route is a 404, so the record is lost too. Rate limits (429) or dropped connections also lose records, and records from the old widget could be written twice |
| The widget creates a ref per question and sends it with both requests | The unmatched record path stays the same, so inquiries are kept even if the AI is down | One linking column is added to each table |

I picked the second. The admin inbox's basic job is "never lose a missed question", and the first approach lets an AI outage break that job.

The ref is 24 random characters generated fresh for each question. The same visitor's next question gets a different value, so it does not become a visitor identifier. The server accepts only a fixed character set and length.

I put the migration that adds the columns where the app is created, not in the admin module. A server running without the admin screen still records AI answers, so if it lived on the admin side, the server could write before the columns exist and fail. The tests include starting the server against an old DB file without those columns.

## The rule for splitting tabs

When the same question comes in several times, the inbox shows it as one group. A group goes to the "AI answered" tab only when **every** record in it is grounded. If even one is not grounded or has no AI answer, it stays in new inquiries. The waiting count uses the same rule.

I could have made it looser, "if any record is grounded". But I judged that if the AI answered the same question once and failed once, an admin should look at it. Records from the old widget, which sends no ref, are not linked to AI answers, so they go to new inquiries. That means deploying the server first does not break anything.

## Needs-check markers in drafts for questions with no material

Once the tabs were split, the admin's next job was writing a new FAQ. I handled two cases differently.

- **Questions the AI answered from the material.** The new FAQ body is prefilled with that answer. Since this means material already exists, the screen also notes that "link to an existing answer" may fit better.
- **Questions with no material.** The screen shows a "This question was not in the material" warning and an "AI draft" button. Pressing it has the AI gather related material and fill in a draft title, keywords, and body.

The draft prompt includes the rule "do not invent facts that can't be confirmed from the material; write `[확인 필요: what to check]` in their place". At first I planned only an on-screen warning, but a warning can be ignored on the way to saving. So I put this marker into the repository's content check. If `[확인 필요` remains in a title or body, the check fails, and neither saving nor CI passes.

```diff
  // Example: add a needs-check marker test to the document check
  for (const doc of docs) {
+   if ((doc.title + "\n" + doc.body).includes("[확인 필요"))
+     errors.push(`${doc.id}: 확인하지 않은 곳이 남아 있다. 확인해 채우거나 지운다`);
    if (/\d[\d,]*\s*원/.test(doc.body))
      errors.push(`${doc.id}: 본문에 금액이 있다`);
  }
```

(The new message says an unchecked spot remains and must be filled in or removed. The existing one rejects amounts in won in the body.)

It sits in the same place as the existing check that blocks amounts in the body. The draft rules also say "do not write amounts", so if the AI invents a price, the same check catches it.

When I generated a draft for "How many days does card payment settlement take for my shop?", the body included `[확인 필요: PG사별 카드결제 정산 주기와 입금 조건]` (needs check: settlement cycle and deposit terms per payment gateway), and saving it as-is was rejected. The material has no settlement period, so the AI left a blank instead of inventing a number of days.

## What I gained and what remains

The gain is that only inquiries an admin actually needs to see stay in the waiting list. Questions with no material also start from a draft with the spots to check marked, not from an empty screen.

Some things remain. The grounding marker is the model's self-report, so if the model invents something not in the material and still marks it grounded, it slips through. That is why the "AI answered" tab stays as a place admins skim now and then. The rejection message also still shows an internal file path, which I have not cleaned up yet. These features went to the production server together with the answer-material DB switch on 2026-12-04. Putting the widget on the real site is still pending, so for now this is being tested inside the company.
