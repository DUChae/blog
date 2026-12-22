---
title: "Side by side with other companies' chatbots, the part after the answer was empty: three features we added, minus human handoff"
description: "I compared our help chatbot with commercial customer support bots and added three things, leaving out human handoff. A bubble that speaks up when a visitor stays on a page, a metric for how…"
translatedFrom: 2026-12-22
source: obsidian
---

During a full review, I listed the features of seven other companies' customer support chatbots next to ours. On the answering side we were already similar or even ahead in places, such as showing answers with their source documents and showing prices as cards. But we could barely tell what a visitor did after seeing an answer.

> **Summary in 3 lines**
> Problem: Other bots spoke up first, measured whether a conversation was resolved, and handled tasks like lookups. Ours did none of the three.
> What I built: per-page proactive bubbles, per-conversation outcome metrics with estimate submission tracking, and domain availability lookup over public RDAP.
> Checked: unit tests and browser tests (with fake responses). It is not deployed yet, so there are no real visitor numbers.

## The columns missing from the comparison table

I compared commercial customer support bots and the chatbots of website builder companies, based on each company's public product pages and help docs. Keeping only the common features that ours lacked gave this list.

| Common feature in other bots | This decision |
|---|---|
| Handing off to a human agent | Not done |
| Speaking up based on page behavior | Added |
| Per-conversation metrics like resolution rate | Added |
| Doing a task instead of answering, like order lookup | Only domain lookup |
| Screenshot attachments | Not done |

Human handoff was a core feature of almost every service I compared. I still left it out of this round. From the start, this chatbot decided not to put the contact path up front, showing the contact button and phone number only when it cannot find an answer. I also left out screenshot attachments. Screenshots can carry names and contact details, so image storage and a retention period would have to be decided first.

## Stay on the pricing page for 20 seconds and the bubble changes

This chatbot shows a small bubble above its button, and the bubble's second line cycles through popular questions every 4 seconds. I added per-page lines to it. When a visitor stays on the pricing, product, or free skin page for a set time (20 to 25 seconds), the second line changes to text for that page.

The pages and text live in a data file, not in code. Below is a generalized example with the same structure.

```json
{
  "path": "/pricing/",
  "questions": ["..."],
  "nudge": {
    "text": "요금이 궁금하세요? 월 이용료를 바로 알려드려요.",
    "afterSec": 20,
    "target": "pricing"
  }
}
```

It does not open the chat window by itself. I kept the earlier decision that the window never opens on its own outside the main page. Time is counted only while the bubble is visible, and not while the tab is hidden or the cursor is in a text field. In one tab, each page changes the line only once.

I fixed one thing during review. In the first version, clicking the bubble put the bot's own line ("Curious about pricing?") into the conversation as if the visitor had typed it. Now the title of the document that answers it ("Pricing") is used as the question. A browser test covers this.

There are things I gave up. On mobile the bubble itself is hidden, so this feature does not show there. Screen readers do not announce the change either. The existing bubble that changes every 4 seconds is not announced, so I matched that behavior.

## Counting per conversation, not per question

The dashboard already had "share of today's questions answered from our docs." That number cannot tell what a visitor did after getting an answer. So I gave each conversation a single outcome.

| Outcome | Rule |
|---|---|
| Moved on | Clicked a button in an answer (page link, estimate form, contact, phone) |
| No answer | The last question found no answer, or the visitor chose "not helpful" |
| Read and left | Everything else |

When several things happen in one conversation, the first matching row from the top wins. It is one SQL query. All conversation records are stacked into the same shape and then grouped by conversation. Below is a generalized example.

```sql
-- Example: events stacks records with conversation id, time, answered(1)/not found(0), moved, and complaint flags
SELECT CASE WHEN moved THEN 'moved'
            WHEN down OR fail_at > COALESCE(ok_at, '') THEN 'failed'
            ELSE 'done' END AS outcome,
       COUNT(*) AS conversations
FROM (
  SELECT conv,
         MAX(CASE WHEN ok = 1 THEN at END) AS ok_at,
         MAX(CASE WHEN ok = 0 THEN at END) AS fail_at,
         MAX(moved) AS moved, MAX(down) AS down
  FROM events GROUP BY conv
)
GROUP BY outcome;
```

To do this, button click records had to store the conversation id. Before, I deliberately did not store it so that clicks could not be traced to anyone. This time I reversed that decision and updated the security document with it. The conversation id is a random value made per tab, but the same value is in the unanswered question records, so clicks in such a conversation now link to those records.

Old clicks have no conversation id. If old records were counted, conversations where the visitor had clicked a button would be miscounted as "no answer." So the server stores the time this version first started, and only counts records after it. The screen shows when counting began.

## Did a conversation that opened the estimate form actually submit it?

For a site-building company, an estimate request is close to revenue. We already counted clicks on the chatbot's "open estimate form" button. But we did not know whether a submission followed. The estimate form lives on the existing site, not in the chatbot.

So I added one function to the widget script. When the site's submission complete page calls it, the widget sends a submission signal to the server only if the chatbot's estimate button was clicked earlier in the same tab.

```js
// Example: the one line to add on the site's estimate submission complete page
window.ChatWidget?.track("estimate_submitted");
```

What I gave up is precision. Once the chatbot's estimate button is clicked in a tab, any later submission in that tab is counted, even one unrelated to the chatbot. And the existing site's maintainer has to add that one line. Until then, the submission count is 0.

## Domains are checked directly against public RDAP

A question like "Can I buy the domain abc.com?" cannot be answered from docs. So the server asks public RDAP directly. RDAP is a public lookup protocol that returns domain registration data as JSON, and it needs no key.

The server only calls a fixed list of three endpoints (.com, .net, .org). Downloading and using the standard bootstrap list was an option, but I fixed the list so that visitor input cannot decide the request URL. Responses are read like this.

| RDAP response | Answer shown |
|---|---|
| 404 | You can register it now |
| 200 | It is already registered (with the expiry date if present) |
| Anything else, over 3 seconds | We cannot check it here |
| Not in the list (.kr and others) | No lookup, only the domain purchase page button |

From the response, only the status and expiry date are read; the registrant's name or contact details are never returned. Results stay in server memory for 10 minutes, and results that could not be checked are not kept, so a brief error does not stick for 10 minutes. Under the answer, one line says the result is as of the lookup and will be checked again on the purchase page.

I fixed one thing here during review as well. The first version looked up any text that looked like a domain together with words like "possible" or "is there." Then an ordinary question like "Can I run a shop on the company site address?" would fall into a domain lookup. Now it looks up only when the word "domain" or a buying word (register, purchase, buy) is present, and it never looks up the company's own addresses.

```js
// Example: detection rule
const INTENT = /도메인|등록|구입|구매|살 수|사고 ?싶/;
const ALREADY_OWNED = /연결|연장|이전|네임서버|dns|해지|만료/i;

function findDomain(question) {
  if (!INTENT.test(question) || ALREADY_OWNED.test(question)) return null;
  const name = DOMAIN_LIKE.exec(question)?.[1].toLowerCase();
  return name && !isOwnSite(name) ? name : null;
}
```

## What I checked and what is left

All three features were checked with unit tests and browser tests. Domain lookup was tested only with fake RDAP responses, so the real RDAP response shape needs one check before deployment. I have not looked at the dashboard's "conversation outcome" panel with my own eyes yet either.

None of the three is deployed yet. Whether the bubble actually starts more conversations, and what the outcome ratios look like, will be known only after data builds up. Estimate submission tracking starts once the one line is added on the existing site.
