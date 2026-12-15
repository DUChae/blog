---
title: "Useless questions in the admin inbox: filtering at the door instead of deleting"
description: "To clean up the admin inbox where the chatbot's unanswered questions pile up, my first idea was a delete button. Instead I added an ignored tab and bulk actions, and had the widget and the…"
translatedFrom: 2026-12-03
source: obsidian
---

The admin inbox collects the questions the chatbot couldn't answer. Questions not worth classifying were being moved to the done list with "ignore", and the problem was that the done list kept filling up with them. My first idea was "let's add a delete button to the done list." We also talked about keeping profanity and ads out of the inbox entirely.

> **Summary**
> Problem: deleting useless questions changes past numbers on the dashboard and conflicts with the rule that we keep the records.
> Decision: instead of deleting, add bulk ignore and an ignored tab, and filter profanity and ads at the widget and server entry points.
> Result: past stats stay the same. But questions filtered at the door never reach the admin, so I deliberately kept the filter list narrow.

## How the inbox works

When the widget can't find an answer, the question goes into one SQLite table on the server. The admin sees the questions grouped by text and classifies each group as link to an existing answer, new FAQ, needs consultation, or ignore.

This table does two jobs. It is the inbox list, and it is also the "unanswered questions" number on the dashboard, because the daily numbers are row counts from this table. The requirements doc also says "records are kept, not deleted."

## Comparing three options

| Option | Upside | Catch |
| --- | --- | --- |
| Delete from the done list | The list gets truly clean | Past graphs and answer rates change later. The retention rule has to change first |
| Ignored tab and bulk actions | Rows stay, so numbers stay | Someone still has to click on useless questions once |
| Filter at the door | The admin never has to see them | Questions caught by mistake are invisible to the admin too |

I dropped the first one because it shakes past stats. The second and third don't compete; they cover different ranges, so I did both. Clear profanity and ads are filtered at the door, and the remaining ambiguous questions get ignored quickly by a person.

## Ignoring was a UI-only change

The server's classify API already took an array of question ids (up to 500 at a time). So bulk ignore was screen work: add checkboxes to the list and send the ids of the selected groups in one request.

Ignoring many at once also means more mistakes. So I added "move back to new" at the same time. Questions already linked to an answer and handled are not moved back. That question is tied to the change record of the answer material, so moving the question back alone would leave the edited answer in place. Below is an example of the same behavior.

```diff
+ // Example: only consultation and ignored go back to new. Questions linked to an answer are tied to change records, so they are left out
+ function reopen(db: Database, ids: number[]) {
+   const stmt = db.prepare(
+     "UPDATE inquiries SET state = 'new', closed_at = NULL " +
+       "WHERE id = ? AND state IN ('escalated', 'ignored')",
+   );
+   for (const id of ids) stmt.run(id);
+ }
```

While building this I found an existing bug. At the time, when a pending change was canceled and its questions went back to new, their handled time stayed. The dashboard's "handled" count counts rows with a handled time, so canceled questions could keep showing up as handled.

```diff
  // Example: record the handled time whenever the state changes
  function updateState(ids: number[], state: string) {
-   for (const id of ids) stmt.run(state, new Date().toISOString(), id);
+   // Clear the handled time when going back to new so it drops out of the 'handled' count
+   const closedAt = state === "new" ? null : new Date().toISOString();
+   for (const id of ids) stmt.run(state, closedAt, id);
  }
```

## Two places filter at the door

The widget only checks questions that were typed in. Questions picked from a menu or chip are not checked. If a question is caught, the widget shows one fixed message and sends nothing: no unmatched log, no AI request, no answered-count signal. The fixed message has no contact button either. Pointing spam at the inquiry board would defeat the point of filtering.

The widget alone isn't enough, because anyone can call the log API directly. So the server checks again with the same function.

| Path | When caught | Why |
| --- | --- | --- |
| Unmatched log | Returns 204 and stores nothing | Answering as if it was received doesn't reveal what is filtered |
| AI answer | Returns 400 and doesn't call the AI | No AI cost, and it doesn't show up in the dashboard's "recent AI answers" list |

One thing got in the way. I tried to import the normalize function from the matching module, but the server runs TypeScript directly with Node, which can't read a value import without a file extension. The matching module only imported types, so this had never come up. I put the one-line normalize expression in the filter file instead.

```ts
// Example: strip spaces and symbols, then check whether a word is contained
export function containsBannedWord(input: string): boolean {
  const compact = input.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return BANNED.some((word) => compact.includes(word));
}
```

## Why I kept the list narrow

Questions caught at the door never reach the admin inbox. So if a normal question is caught by mistake, nobody is there to notice. A missed swear word ends when the admin ignores it, but a customer question caught by mistake disappears without anyone knowing. So I chose to leave out ambiguous words.

These are the words I left out. Because the check compares substrings, short swear words also appear inside normal words. The tests include both sentences that must be blocked and sentences that must pass.

| Left out | Normal question it would have caught |
| --- | --- |
| A short swear-word root | "시발점이 어디인가요" (where is the starting point) |
| Slang for being ignored | "문의가 씹혔어요 답변 주세요" (my inquiry was ignored, please answer) |
| "꺼져" (get lost) | "화면이 꺼져요" (my screen turns off) |
| Complaints without swearing | "서비스 최악이에요 환불해 주세요" (worst service, refund me) |
| Addresses and domains | "mysite.co.kr 연결이 안 돼요" (mysite.co.kr won't connect) |
| Number patterns | "18만원짜리 상품 있나요" (do you have a 180,000 won product) |

This is a domain company, so most questions with an address in them are real inquiries. The common "it has a link, so it's spam" rule couldn't be used here. On the ad side, I only added words like gambling and adult ads that would never show up as a real question on this site.

## What I gained and what I gave up

What I gained is a way to clean the inbox without touching past stats. Useless questions get ignored many at a time, and mistakes can be moved back. Clear profanity and ads are neither stored nor sent to the AI.

What I gave up is clear too. Filtered questions aren't counted in any dashboard number, so right now I can't tell how many get blocked per day. Spellings with digits inserted between letters get through. As of 2026-12-03, when I wrote this, changing the list meant redeploying code. Questions that came in before the filter aren't affected, so those have to be cleaned up with bulk ignore.

I verified this with tests. The filter unit tests check that the normal sentences in the table above pass, and the server tests check that a caught log isn't stored and a caught AI request doesn't call the AI. The browser test types a swear word, then asks one more normal question, and checks that the outgoing requests don't contain the first one. How much actually gets caught in production is not confirmed yet.

> **What changed later**
> Later I added a "blocked words" screen to the admin. Words added on the server can be inserted, edited, and deleted without a deploy. Only the 43 base words inside the widget bundle are still in code, so changing those still needs a deploy. I write about that decision and implementation in episode 8.
