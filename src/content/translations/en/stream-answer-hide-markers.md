---
title: "Asking two things meant a 10 second wait: streaming the chatbot's answers, and the internal markers that got in the way"
description: "The chatbot now asks back with choices when a question is vague, folds long answers, and shows AI answers as they are written. I wrote about holding back the internal markers at the end of…"
translatedFrom: 2026-12-22
source: obsidian
---

In the previous post I fixed the chatbot to answer everything when two things are asked at once. In exchange, it got slower. Measured locally with the real AI, a full answer took 8.7 to 10.7 seconds, and the visitor saw only a waiting indicator during that time.

> **Summary in 3 lines**
> Problem: Asking two things meant waiting around 10 seconds, vague questions got guesses, and long answers pushed the buttons off the screen.
> What I built: asking back with choices, folding long answers, and showing AI answers as they are written.
> Checked: For 3 questions asking two things, the first text appeared in 3.6 to 4.4 seconds (local, real AI). I also confirmed that text arrives in pieces in production.

## Both before and after the answer were uncomfortable

I asked the deployed chatbot, "My website is acting strange." It asked what kind of problem it was and said "let us know through the contact button below", but there was no contact button under that answer. Then it guessed, and explained what to do when the edit button is missing.

I also looked at public docs of other chatbots and usability research. In [Nielsen Norman Group's study of site chatbots](https://www.nngroup.com/articles/site-ai-chatbot), people disliked long answers and liked well-placed follow-up questions, but were unhappy with irrelevant ones. So I picked three things: asking back, folding, and streaming.

## When a question is vague, ask back with choices

If the question alone does not tell what the visitor wants, the bot asks back briefly and shows 2 to 4 buttons. For "My website is acting strange", a button could be "I can't edit it". Pressing one shows the document tied to that button right away, without calling the AI again.

The AI writing the answer decides whether to ask back. It adds a marker after its question listing button labels and documents, and the server strips the marker and turns it into buttons. Below is an example of the data the widget receives.

```json
{
  "answer": "어떤 점이 이상한가요?",
  "choices": [
    { "label": "글이 안 고쳐져요", "doc": "edit-help" },
    { "label": "화면이 안 열려요", "doc": "open-help" }
  ]
}
```

The server accepts only documents it passed in for this question. If the AI names a document that is not there, that button is dropped, and with fewer than 2 buttons left it is not treated as asking back.

I also narrowed the conditions to reduce irrelevant follow-ups. If it can answer at all, it answers, and if it just asked back, it does not ask again.

| Test questions | Before | After |
|---|---:|---:|
| Of 5 vague questions, asked back with choices | 0 | 5 |
| Of 35 clear questions, wrongly asked back | 0 | 0 |

Each was run once locally with the real AI. There are only 5 vague questions, which I picked myself, and 3 of them match phrases written as examples in the prompt. It does not mean the bot asks back this reliably on vague questions it has not seen.

## Long answers show the key point and buttons first

Document answers come with a one-line summary written by AI. If there is a summary and the body is over 200 characters, the body is folded. The screen shows the summary, the document title, "see details", and the link buttons in that order. Folding uses the browser's built-in `<details>`, so it can be opened with the keyboard too.

```html
<!-- Example: fold only the body, below the summary and title -->
<p>한 줄 요약</p>
<h3>문서 제목</h3>
<details><summary>자세한 내용 보기</summary>본문</details>
<a href="/example/">이동 버튼</a>
```

The buttons sit below the folded body, not right under the summary. The body contains sentences like "press the button below", so moving the buttons up would make the text wrong. I chose 200 characters because it is about eight lines at the panel's width, and I have not tested it with visitors.

Without a summary, nothing is folded. With only a title left, it would look like there is no answer.

## Streaming ran into the internal markers

This chatbot's AI adds markers at the end of its answer. They are lines saying whether the answer came from our documents, which documents it used, and whether it is asking back. That was fine when the server stripped them after receiving the whole answer. If text is passed along as it arrives, a fragment like `[근거:` could reach the visitor first.

So the server holds back "the tail that might become a marker". If a bracket is open and not yet closed, it sends only what comes before it. Once closed, it is removed if it is a marker, and sent if it is ordinary text like "the [Edit] menu". Below is an example with only this idea left.

```js
// Example: answers end with markers like [근거:...] (grounds) or [선택:...] (choices)
const MARKER = /\[(?:근거|선택):[^\]]*\]/g;

function visible(text) {
  const open = text.lastIndexOf("[");
  const pending = open >= 0 && !text.includes("]", open);
  return (pending ? text.slice(0, open) : text).replace(MARKER, "").trimEnd();
}
```

Each time, all the text received so far goes into this function, and only what grew beyond the already sent text goes out. There is one condition to keep. Text that has been sent must not change, whatever comes after it.

The real server also handles markers where the AI drops a bracket or adds spaces. So I fed 37 marker examples one character at a time and checked the condition on 20,000 texts made of randomly mixed fragments. Of 8 questions asked to the real AI, 6 were streamed, no marker leaked in them, and joining the pieces gave the same text as the final answer.

## Document answers are not streamed

Not every answer is streamed. The summary on a document answer has to be thrown away if it contains prices or numbers that are not in the document, and it may also be the verdict "this document is not the answer". I chose showing it after checking over showing it first and taking it back.

So the response format is also decided when the first text appears.

```mermaid
sequenceDiagram
  participant W as Widget
  participant S as Server
  participant A as AI
  W->>S: Question (can receive a stream)
  alt Document answer, over limit, error
    S-->>W: Same JSON or status code as before
  else Answer newly written by AI
    A-->>S: Text pieces
    S-->>W: Text pieces without markers
    A-->>S: End (with markers)
    S-->>W: Final answer with buttons and sources
  end
```

Requests that do not say they can receive a stream get the same JSON as before. This keeps old widgets still in browsers from breaking.

One more thing cut the waiting time. When the topics split at connecting words each clearly match a different document, it is certain that no single document can answer everything. In that case the server skips the summary verdict and writes the answer right away.

| Same 3 questions asking two things | First text | Total |
|---|---:|---:|
| Before | after everything arrived | 9.6 to 10.7 s |
| After | 3.6 to 4.4 s | 6.1 to 6.8 s |

Both were measured once each, locally with the real AI. Before, I called the server functions directly, and after, I asked over HTTP, so the methods are not identical. One other question asked right after starting the server took 9.9 seconds to the first text and 13.4 seconds in total. I did not break down why.

## On screen, only the text grows

If the screen keeps scrolling down while the text grows, it is hard to read. So when the first text appears, the question moves to the top once, and after that the scroll is left alone. Buttons and sources appear after the answer is complete.

For screen readers, the text being written is hidden and the finished answer is announced once. Reading out every piece would be hard to listen to. In return, visitors using a screen reader do not benefit from the faster first text.

While looking at the screen with the real AI, I fixed one more thing. When the AI put blank lines between numbered items, the list split into several and every number showed as 1. I changed it to count from the number written in the text.

## What I checked and what is left

Unit tests and browser tests passed in CI. I also confirmed that the new tests fail on the code before the change.

After deploying, I checked that nothing in the middle collects the response. There are a CDN and a proxy between the visitor and the server, and if either one gathers it and sends it all at once, streaming loses its point. I sent one question asking two things to production 4 times in a row. The first text came at 2.9 to 3.6 seconds and the last at 5.8 to 6.9 seconds, with text arriving steadily in between.

However, two other questions I had sent at the same time just before that took over 7 seconds and then arrived within 0.5 seconds. I do not know why yet. I also have not checked real screen reader output or browsers other than Chromium, and whether fewer visitors leave can only be known once data builds up.
