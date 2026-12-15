---
title: "AI-written FAQ keywords stole other questions and missed their own"
description: "I had the AI draft FAQs from questions the chatbot could not answer. One draft's keyword was so broad it took another document's question, and another draft's keywords were so long they did…"
translatedFrom: 2026-12-09
source: obsidian
---

An admin clicked the AI draft button in the inbox and tried to save a portfolio FAQ, and the save was blocked. It did get saved in the end, but when I opened it later, that FAQ did not even match its original question.

> Problem. AI-generated FAQ keywords once took another document's test question, and once did not match their own question.
> Cause. Matching means "the keyword appears verbatim in the question", but the draft prompt never said so, and the save check only looked one way.
> Fix. Before returning a draft, the server checks its keywords in both directions with the same match function. Production has not been redeployed yet, so there are no production results.

## Two symptoms that surfaced differently

Each answer document in this chatbot has keywords, and the browser compares them with the question to pick an answer. Questions it cannot answer pile up in the admin inbox, where the admin edits and saves an AI-written FAQ draft. On save, the server checks that the test questions still go to their original answers (the safeguard from part 7).

The first symptom hit that check. The portfolio draft had the keyword "website building" (홈페이지 제작), and the test question "I'd like a quote for building a website" (홈페이지 제작 견적 받고 싶어요) went to the new draft instead of the quote document. So the save was blocked.

The second symptom hit nothing. I opened the saved FAQ through the production content API, and its keywords looked like this (I changed the company name).

| Saved keyword | Contained in "Were all the sites in the portfolio built by you?" (포트폴리오에 있는 사이트는 모두 저희가 만든 건가요?) |
| --- | --- |
| 포트폴리오 실제 제작 (portfolio actual build) | No |
| 포트폴리오 사이트 (portfolio site) | No ("포트폴리오**에 있는** 사이트") |
| 회사이름 제작 사례 (company-name build cases) | No |
| 무료형 포트폴리오 (free-plan portfolio) | No |
| 독립형 포트폴리오 (standalone portfolio) | No |

The FAQ title was that very question, and not one of the five matched. There was a check guarding the test questions, but nothing checked "does this draft answer the question it came from", so it saved silently.

## The cause: the model did not know the matching rule

The match function looks like this (example).

```ts
// Example: if a keyword appears verbatim in the question, add its length to the score
let score = 0;
for (const keyword of candidate.keywords) {
  const k = normalize(keyword); // lowercase, keep only letters and digits
  if (k && q.includes(k)) score += k.length;
}
```

A keyword has to appear verbatim inside the question, and the score is the sum of the matched keyword lengths. So a broad keyword beats a short existing one ("홈페이지제작" scores 6 and beats "견적" at 2), and a long one never appears in the question at all.

The draft prompt did not include this rule. After the first symptom I added a line saying "leave out broad words like 'website' and 'build'", but that line still did not say "a keyword only matches if it appears verbatim in the question". I could not confirm whether the long keywords in the second draft came from that line.

## Let the server check instead of trusting the model

I changed the prompt to explain the matching rule and ask for 6 to 8 short core words (2 to 8 characters). Whether the model follows it varies every time, though, so before returning a draft the server now checks both directions with the same `match` function. Below is an example that merges the two changes I made separately.

```ts
// Example: check the keywords both ways before returning the draft
const draft = parseDraft(text);
return {
  ...draft,
  keywords: addQuestionIfMissed(
    dropStealingKeywords(draft.keywords), // drop keywords that take test questions
    question,                             // if it still misses its own question, add the question
  ),
};
```

`dropStealingKeywords` adds the keywords one at a time from the front and drops any keyword that sends even one test question to the draft. Scores add up, so it checks them cumulatively instead of one by one.

`addQuestionIfMissed` checks whether the remaining keywords bring the original question to the draft. If not, it adds the question itself as a keyword (trailing punctuation removed, only when 40 characters or less), and skips that if the new keyword takes a test question. The whole question is the longest keyword, so when the same question comes in, it almost always wins.

## What I got and what I gave up

I verified both checks with unit tests. Only "website building" gets dropped, the portfolio question gets the question itself added as a keyword, and a question that already matches or is over 40 characters is left alone. When I ran the changed prompt against the real AI twice with the same question, both runs included short keywords like "포트폴리오" (portfolio), "제작 사례" (build cases) and "만든 사이트" (sites you built). That is two runs, so please read it only as a tendency.

There are things I gave up. The full-question keyword is strong only for questions almost identical to that sentence, and reworded questions still rely on the short keywords. Questions over 40 characters are not corrected. Once an admin edits the draft keywords by hand, this check does not run again, so checking at save time whether the inquiry goes to the new answer is left as the next task. The portfolio FAQ that was already saved is not fixed automatically, so the admin has to add keywords by hand.
