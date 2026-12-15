---
title: "I drew a score threshold to filter weather questions, but they overlapped with related ones"
description: "The AI answered questions unrelated to the service, and they piled up in the admin inbox. I tried to filter them with one semantic score threshold, but the lowest related score was below th…"
translatedFrom: 2026-12-11
source: obsidian
---

The chatbot dutifully sent questions like "How's the weather today?" and "Recommend a lunch menu" to AI generation. With no material to answer from, they also piled up in the admin inbox. The question came up whether we should filter these to some degree.

> Problem. Questions unrelated to the service used AI calls and piled up in the admin inbox.
> Measurement. Meaning scores alone cannot separate them. The lowest score among 112 related questions was 0.630, and the highest among 20 unrelated questions was 0.711.
> Fix. Clearly low scores are filtered at a threshold (0.60) without AI, and for the rest the AI marks its answer at the end. A separate check found two misjudgments, and I fixed the prompt.

## Unrelated questions piled up in the inbox too

When a question comes in, the server scores each page by meaning (the hybrid search from the previous post). If no page is certain, the AI writes an answer from the material. Questions that go to generation stay in the admin inbox as "unanswered inquiries", so the admin can look at them and write an FAQ.

Weather and food questions had no certain page either, so they went to generation. Each one cost an AI call and an inquiry for the admin to handle.

## One score threshold could not split them

The simplest approach is "if the top meaning score is low, it is unrelated." So I measured the top score for two groups with the embedding model.

| Group | Questions | Top meaning score |
| --- | ---: | --- |
| Related (94 test questions + 18 reworded questions) | 112 | Lowest 0.630 |
| Unrelated (weather, food, stocks, greetings, etc.) | 20 | 0.571 to 0.711 |

The ranges overlap. "What's your name?" (0.711) and "Are you hiring?" (0.705) scored higher than many related questions. A threshold at 0.70 would catch related questions, and one at 0.60 would let most unrelated ones through.

## I split it into two layers

The first layer is a low threshold that touches no related question. If no keyword matches and the top meaning score is under 0.60, the bot does not call the AI. It shows a "here's what I can answer" notice and category menu buttons. It does not store the question, only a daily count. This layer caught 5 of the 20 unrelated questions (weather, rain, dog walks, train times, soccer).

The rest go to the second layer, the AI's judgment. The generation prompt says "if the question is unrelated to the service, end the answer with `[범위밖]`". The server strips that mark and sends the inquiry to the "Ignored" tab of the admin inbox. If the admin finds a wrong catch, they can restore it.

The measurements from the coding agent that did this work looked good. None of the 112 related questions hit the threshold, and the AI misjudged none of 8 unanswered related questions as out of scope. It filtered 19 of 20 unrelated questions. The one that slipped was "What's the exchange rate?", where keywords picked the pricing menu first.

## A separate check found two misjudgments

The questions in that measurement were chosen by the side that did the work, so I picked 12 questions that might sit on the boundary and ran them through the real AI again. Two things came up.

"Where is your office?" was caught as out of scope. The prompt listed "company hiring or office amenities" as out-of-scope examples, and the model seems to have read anything about the office as out of scope. And for "Recommend a lunch menu", it added the mark correctly, but the answer actually recommended a menu, something like "I'd recommend kimchi stew or bibimbap."

I fixed two lines of the rules. Example: the lines below are not the actual prompt, only the direction of the change.

```diff
- 범위 밖 질문에는 안내 범위를 짧게 알린다.
+ 범위 밖 질문에는 그 내용(추천, 정보, 조언)을 답하지 말고 안내 범위만 짧게 알린다.
- 채용이나 사무실 편의시설 같은 문의는 범위 밖이다.
+ 채용이나 주차 같은 문의는 범위 밖이다.
+ 위치, 연락처, 상담 시간, 결제처럼 서비스를 이용하는 데 필요한 질문은 범위 안이다.
```

| Question | Before | After |
| --- | --- | --- |
| Where is your office? | Out of scope | In scope ("not confirmed in the material, please contact us") |
| Recommend a lunch menu | Out of scope, but recommended a menu | Out of scope, notice only |
| 3 related questions | | All 3 in scope |
| 6 unrelated questions | | All 6 out of scope, no content answered |

Each is one run with the same AI model. After the fix the sample is only 9 questions, so read it as a trend. In a real browser I also confirmed that the weather question showed the notice and category buttons without AI, and the lunch question showed the scope notice and its inquiry went to the "Ignored" tab.

Limits remain. The second layer is still the model's judgment, so the same question can come out differently from call to call. Questions like "What's the exchange rate?", where keywords pick a page first, skip this filter. It was just turned on in production, so I plan to look again at how much it actually catches once the Ignored tab and daily counts build up.
