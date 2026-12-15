---
title: "A filter that needed a deploy to block one word: moving it to an admin screen, and the limits that stayed"
description: "The blocked-word list lived in the widget bundle, so blocking one new phrase meant a deploy. I moved the extra words to a SQLite table and an admin screen, and kept the limits."
translatedFrom: 2026-12-06
source: obsidian
---

In post 3, while cleaning up the admin inbox, I built a filter that keeps profanity and ads out at the door. One of the conclusions there was "to change the list, you have to deploy the code again." Looking back, that was the part that hurt most. New ad phrases change while the service is running, and blocking one of them dragged along a PR, checks, a build, and a deploy. It amounted to spending an afternoon on a single phrase.

> **Summary**
> Problem: The blocked-word list lived in the widget bundle, so blocking a new word meant changing code and deploying.
> Fix: The 43 words the widget uses on its own stay in the bundle, and every other word lives in a server SQLite table (`blocked_word`) and an admin screen, where it can be added, edited, and deleted without a deploy.
> Result: Adding one word became one input on the admin screen. On the other hand, the base 43 are still in code, and the admin can't see the questions that were filtered, so a false positive goes unnoticed.

## When one line in a list waited for a deploy

The filter works like this. When the widget receives a question, it first looks for a blocked word inside the text with case, spaces, and punctuation stripped. If it finds one, it shows a single fixed message and sends neither an unmatched log nor an AI request. Since the widget can't be trusted, the server runs the same function once more, and for logs it answers 204 as if it received them, without saving anything.

The problem was that this list was one array in `src/blocked.ts`. To add a word I had to edit that file, run types, lint, and tests, rebuild the widget and the server, and bring up new containers. The widget script is served with `no-cache`, so a visitor picks up the new list on their next visit, but first it had to pass through the deploy gate.

Finding a new ad phrase in production left two options. Leave it until the next deploy, or, if it was urgent, pull a deploy forward because of one phrase. I didn't like either.

## Why it started hard-coded

That was the right choice at the time. This chatbot picks answers in the browser, and the widget has to work even if the server is down. If the blocked list lived only on the server, the widget would send the question first and only then hear that it was blocked. The visitor would wait and then see the fixed message, and if the server didn't respond, a question that should have been blocked would go out as a plain "not found" notice.

So the decision to block had to be something the widget could make alone, and the list had to be in the bundle. The server imported the same file and checked it once more against the same rule. Keeping the list in code wasn't laziness; it was the condition "block even without the server."

## Three ways to split it

I compared three ways to remove the deploy while keeping that condition.

| Option | Upside | Catch |
| --- | --- | --- |
| Keep everything in code (current) | Blocks without the server, and the list is in one place | One word needs a deploy |
| Move everything to the DB | No deploy needed | The widget has to fetch the list from the server, so it can't block before the fetch or when the fetch fails |
| Base in the bundle, additions in the DB | The base blocks without the server, and added words change without a deploy | The check is split in two places, and added words depend on a server response |

I chose the third. "The base list that must always block" stays in the bundle, and "the list that grows while the service runs" lives on the server. The criterion was one question: does the service break if this word disappears? Words that could never be a normal question on the site, like profanity and gambling or adult ads, went into the base; new ad phrases that appear over time went into the added list.

## One table, one normalization

I added one more table to the server's SQLite.

```sql
-- Example: a table for the words admins add
CREATE TABLE IF NOT EXISTS extra_words (
  word TEXT PRIMARY KEY,       -- stored only in normalized form
  added_at TEXT NOT NULL
);
```

Before saving a word I normalize it the same way as the question: lowercase, then keep only letters and digits. That way "코인 리딩!" (coin reading) is stored as "코인리딩", and the question side is converted the same way so the two line up.

```ts
// Example: normalize with the same rule as questions, and check the base list and added words the same way
export function normalize(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function isBlocked(question: string, extra: readonly string[] = []): boolean {
  const text = normalize(question);
  return [...BASE_WORDS, ...extra].some((w) => text.includes(w));
}
```

`extra` is the words the admin added. The server reads them from the table on every request and passes them in.

```ts
// Example: read the added words from the table on every request and pass them in
const readExtra = () => db.prepare("SELECT word FROM extra_words").all().map((r) => r.word);
const blocked = (question: string) => isBlocked(question, readExtra());
```

The table is small. An admin adds a few words a day, so it is unlikely to reach hundreds, and at that size a lookup per request is not a burden. A cache on top would only create the confusion of "I added it, but the next request didn't catch it", so I didn't add one.

## Four APIs

The blocked-word API has four calls. All of them check the login session first.

| Request | What it does | Response |
| --- | --- | --- |
| `GET /admin/api/blocked-words` | Returns the added words (newest first) together with the base list | 200 `{ words, base }` |
| `POST /admin/api/blocked-words` | Adds a word | 201 `{ word }` |
| `PATCH /admin/api/blocked-words` | Changes the `from` word to `word` | 200 `{ word }` |
| `DELETE /admin/api/blocked-words` | Deletes a word | 204, 404 if absent |

Validation is short. If the normalized value is empty or longer than 30 characters, it returns 400. And before saving it checks whether the word is already blocked. That check runs by passing the new word straight into `isBlocked`.

```ts
// Example: check the normalized length, and reject a word that is already caught
const word = normalize(body.word);
if (!word || word.length > 30) return reply(400, { error: "1 to 30 letters or digits" });
const saved = readExtra();
if (isBlocked(word, saved)) return reply(409, { error: "already blocked" });
db.prepare("INSERT INTO extra_words (word, added_at) VALUES (?, ?)").run(word, new Date().toISOString());
return reply(201, { word });
```

## Why the duplicate check is a substring check

This check blocks "a word that is already caught", not "the same word". So if the base list has `카지노` (casino) and you add `카지노` again, it's 409; if `코인리딩` exists and you add `코인리딩방` (a coin-reading chat room), that is also 409. The latter is because the new word contains a word that is already blocked, so there is nothing to widen.

The other direction stays open. Changing `코인리딩` to `코인리딩방` returns 200, because the check leaves out `from` itself when comparing.

```ts
// Example: an edit (PATCH) leaves the original word from out of the comparison
const from = req.method === "PATCH" ? body.from : null;
if (req.method === "PATCH" && !saved.includes(from)) return reply(404);
const others = saved.filter((w) => w !== from); // compare without the word itself
if (isBlocked(word, others)) return reply(409);
```

I pinned these boundaries with tests. Editing a word that doesn't exist returns 404, editing it to a value that contains another word returns 409, and widening it to a value that contains it returns 200. On top of that, trying to add a word from the base list (`바카라`, baccarat) also returns 409.

## The admin screen

The screen is one list. Type a word into the input and it saves right away, press "edit" on a row and it turns into an input in place, and "delete" removes it without a confirmation. Once deleted, questions get through again starting with the next one.

Below the list is a collapsible "43 base words". The base list today is 35 profanity and insults and 8 gambling and adult ads. Here they are view-only; you can't edit them. The screen says so too: "These live in the widget code and can't be changed here."

The input takes up to 50 characters. The server normalizes and then caps at 30, and since punctuation drops out and shortens the length, I gave the screen a little slack. If it goes over 30, nothing is saved and the reason the server returned appears under the input.

I put a warning on the same screen: "Blocked questions never reach the inquiry list, so if something is blocked by mistake you won't know. Avoid short words that appear inside normal sentences." That one line is the most important guidance on this screen. I come back to it below.

## The limits that stayed

The weak point of this feature is that nobody learns about false positives. A blocked question is left out of the unmatched log and the AI records. So the screen can't show a number like "this word blocked 3 questions last week", and if a real inquiry is blocked by mistake there is no way to know.

Post 3 kept the base list deliberately narrow for the same reason. A short profanity stem also blocks "시발점이 어디인가요" ("where is the starting point?"). On the other hand, one missed profanity ends when an admin ignores it, but a customer's question blocked by mistake disappears without anyone knowing. The same standard applies to words an admin adds by hand, so I left that sentence on the screen.

The second limit comes from the check being split in two places. Base words are blocked by the widget on its own, so the request never leaves. Added words are blocked by the server. The widget doesn't know the added words, so it sends the question, and when the server returns `{blocked:true}` instead of an AI answer, the widget draws the fixed message then. The log isn't saved either way.

So if the AI is off or fails, the shape is a little different. The question still isn't saved, but the visitor sees the original not-found notice instead of the fixed one. The blocking result is the same and only the screen differs, and to remove that difference the widget would have to know the added words too, which breaks the "block without the server" condition again. For now I accepted the difference.

The third is that there is no record. Nothing keeps who deleted which word and when. I judged these values weren't as dangerous as the 43-word base list, but with more than one admin I'll have to revisit that judgment.

## How I checked it

| What I looked at | How |
| --- | --- |
| A normal sentence isn't caught | 9 unit tests (must block) and 8 (must pass) |
| An added word blocks the AI and the log | In server tests I inserted a word directly into the table and confirmed 0 AI calls and 0 saved rows |
| The screen and API boundaries | In admin tests: 401 before login, 400 for an empty value, 409 for a duplicate, 204 and 404 for delete |
| The screen runs end to end | A browser test adds a word, edits it in place, deletes it, and expands the base list |
| When the server says it blocked | In a browser test I pinned the response to `{blocked:true}` and checked that the fixed message appears |

The browser test runs against the real server. So adding a word on the screen shows it in the list, editing changes the value, and deleting empties the list, all checked in one pass. For the widget I pinned the server response, to check separately that the fixed message appears even when a word is blocked later, like an added word.

## What I gained and what I gave up

What I gained is that blocking one word dropped from a deploy to a single input. I can now fix the filter at the speed ad phrases change. And because the base list stays in the bundle, the most common profanity and ads are still blocked even if the server dies.

What I gave up is clear too.

- I can't see false positives. Filtered questions aren't counted anywhere, so neither how many were blocked per word nor whether a real question was swallowed without a trace adds up.
- The check is split in two places, so added words are blocked after the request goes out. The result is the same but the screen differs a little, and with no AI that difference shows.
- The base 43 are still code. Changing that list needs a deploy, as before.
- There is no per-word record, so I can't trace back who changed what.

The next post is about the admin dashboard. To see how many questions came in and how many were answered each day, I added a chart by date, and one chart library brought the admin bundle to 550,000 bytes. I'll write what that choice gained and what it cost.
