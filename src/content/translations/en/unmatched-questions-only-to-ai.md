---
title: "Adding AI to a keyword chatbot: why only the unmatched questions go to the model"
description: "The help widget on our company homepage picks answers in the browser by keyword. When a visitor phrased things a little differently, it had nothing to say. This post is about filling that g…"
translatedFrom: 2026-12-03
source: obsidian
---

The help widget on our company homepage matches questions by keyword and picks an answer. But if you asked with wording that wasn't in the material, all you got was a bubble saying "I couldn't find an answer to this question yet" and a contact button. For a visitor, that's just a dead end.

> **Summary**
> Problem: keyword matching can't say anything when the material has no matching wording.
> Fix: matching stays in the browser as before, and only unmatched questions are masked by the server and sent to an AI gateway.
> Result: the API key lives only on the server, and if the AI fails the widget falls back to the original screen.

## How it worked before

The widget goes onto the site as a single script tag, and every answer is built inside the browser. The source answers are JSON and Markdown files in the repository, bundled at build time.

Matching is simple. The question is lowercased and stripped of spaces and punctuation, and the answer whose keywords contained in it add up to the greatest length wins. If no keyword matches, it's unmatched.

The server only receives and stores unmatched questions, after both the browser and the server mask phone-number and email patterns as `***` and cut the text to 200 characters. From the start, the rule was that the content of answered questions does not go to the server.

> **Added later**
> On 2026-12-02 the admin dashboard started counting "questions answered from the material." When the widget finds an answer, it sends only `{type:"answered"}` with no question text, and the server adds to a per-day count. The rule that matched question text never reaches the server still holds.

## There were three ways to go

| Option | Upside | Catch |
| --- | --- | --- |
| Send every question to AI | Answers even when wording differs | Every question goes to the server and outside. Cost and waiting time on every request |
| Call the AI directly from the browser | No server work | The API key ends up in a public script |
| Relay only unmatched questions through the server | Matched answers still appear immediately. The key stays on the server | If matching picks the wrong answer, AI never gets a chance |

I dropped the second one right away. A key shipped to the browser can be pulled out and used by anyone. The first one ran straight into the rule that answered questions don't go to the server.

## Only unmatched questions go through the server to AI

So I went with the third. On the widget side, the change is almost one line. Below is an example with the same structure.

```diff
  // Example: only questions keyword matching missed go to the server
  const match = findByKeyword(question); // keyword matching in the browser
+ const pending = match ? null : askModel(question); // only to the server when nothing matched
  await showTyping();
+ const reply = pending ? await pending : null;
  if (match) showAnswer(match);
+ else if (reply) showAiReply(reply);
  else showFallback();
```

If the AI fails or times out, `askModel` returns `null` and the widget shows the contact guidance as before. Without AI, the original screen is still there.

The request is sent as `Content-Type: text/plain`. That way, even a POST to another domain doesn't trigger a CORS preflight. In exchange, the server reads the body as JSON itself and checks its shape.

The server's `/api/ask` reuses the same gate as the unmatched-log API. A disallowed origin gets 403, and a body over 4KB gets 413. The question is masked once more on the server. The per-IP limit is counted separately from logging, and AI gets a tighter 10 requests per 10 minutes.

```ts
// Example: logging and AI go through the same gate; only the counters differ
if (!allowedOrigins.has(origin)) return reply(res, 403);
const limitKey = isAiRoute ? `ai:${ip}` : ip; // AI is counted separately, with a lower limit
if (overLimit(limitKey, isAiRoute ? AI_MAX : LOG_MAX)) return reply(res, 429);
const body = await readBody(req, 4096).catch(() => null);
if (body === null) return reply(res, 413);
const question = parseQuestion(body);
if (!question) return reply(res, 400);
const answer = await model.ask(mask(question)).catch(() => null);
if (!answer) return reply(res, 502);
```

## All the material as grounding, but no making things up

The AI got all of the source answers as the system prompt. When the server starts, it reads the JSON and Markdown once and builds a prompt of about 22,000 characters (about 44KB in UTF-8), and every request reused the same prefix. In episode 6 I changed it to send only the 8 documents closest to the question, cutting input to about 2,000 tokens per question.

The first rules had no line saying "gather related material and answer." I wanted the AI to say what it could from nearby material even when nothing matched exactly, so I added that line. In exchange, I drew one line in the sand.

```text
Example: rules added to the system prompt
- 꼭 맞는 자료가 없으면 가까운 자료 여러 개를 묶어 말할 수 있는 데까지 답한다.
- 자료로 뒷받침되지 않는 사실(가능 여부, 금액, 기간, 절차)은 만들어 내지 않는다.
  그런 부분은 "자료로는 확인되지 않는다"고 말하고 문의 버튼을 안내한다.
- URL이나 전화번호는 만들어 내지 않는다.
```

(In English: answer as much as the related material allows even without an exact match; never invent facts the material can't support, such as whether something is possible, prices, durations or procedures, and for those parts say "the material doesn't confirm this" and point to the contact button; never invent URLs or phone numbers.)

After the change, I sent four questions that weren't covered by the material (whether we build sites on a particular CMS, a feature for a specific industry, foreign-language sites, and production time) and read the answers myself. They pulled together related material, and none of them invented facts that weren't in the material. That's four answers read by a person, so I can't call it an accuracy number.

## What I gained and what I gave up

The gains are clear. The key is only in a server environment variable, and matched questions still never pass through the server. If the AI goes down, the widget just falls back to the old widget.

There are things I gave up too. If keyword matching picks a wrong answer, AI never gets a chance to step in. I'm covering that with a test question set and the unmatched-question triage in the admin screen.

AI answers take waiting. Timing it myself with short questions, it took 3 to 12 seconds. There was also the cost of sending a 22,000-character prompt with every request. Later, in episode 6, I switched to only the 8 closest documents, which cut input to about 2,000 tokens per question. Splitting limits per member would need a signed token from the existing site, so for now there's only the per-IP limit.

The next post is about the 502 I ran into while putting this on a real server. The container was fine, but from outside it was a 502.
