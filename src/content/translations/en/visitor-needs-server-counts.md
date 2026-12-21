---
title: "When AI grouped visitor questions, complaints got mixed into 'wants': a needs analysis where the server does the counting"
description: "I built a dashboard where AI groups the questions piled up in a chatbot into themes, to help decide which feature to build next. Why I kept numbers away from the AI, how it runs once a week…"
translatedFrom: 2026-12-21
source: obsidian
---

I gave AI 100 test questions and had it group them into "want" and "complaint" themes. The result looked plausible, but questions saying something didn't work or was inconvenient had landed in "want" themes too. If complaints don't show up on a screen meant for deciding what to fix, the screen is less useful.

> **Summary**
> Problem: The chatbot kept collecting questions, but the planning and development teams had no screen to look at when deciding what to build.
> What I built: AI only groups questions into themes and writes suggestions. The server fills in counts and example questions from the records. The last 30 days are analyzed automatically once a week, and past results are kept.
> Checked: Analyzing 100 test questions with the real model took 23 to 25 seconds (local PC). I have not checked it with questions collected in production yet.

## A list of questions wasn't enough to pick the next feature

The admin screen of this chatbot already had a list of unanswered questions and a ranking of frequent ones. That is enough for someone who edits answer documents.

The audience was different this time. The sales planning and development teams wanted to use it to decide which features of the website to develop further. For that, you need groups such as "how many questions ask for bookings, how many got stuck connecting a domain" rather than single questions.

## AI only groups; the server counts

I added a "Visitor needs" panel to the dashboard. Each theme shows whether it is a "want" or a "complaint", a summary, a feature suggestion, counts, and real example questions. Below is the screen a browser test drew with made-up data.

<img src="/images/vault/admin-needs-panel-09b7383a.png" alt="Visitor needs panel showing the type, count, summary, feature suggestion, and real questions for each theme" loading="lazy" />

The numbers on this screen become grounds for the order of development. So the model doesn't fill in the count field. The server sends each question with an id, and the model returns only the ids that belong to each theme. The server then looks up the records by id and fills in the counts and examples.

The flow looks like this. Only the one box in the middle goes through the model.

```mermaid
flowchart LR
  A[Masked question records] --> B[Merge identical questions and add ids]
  B --> C[AI: group ids into themes, write summaries and suggestions]
  C --> D[Server: fill counts and examples by id]
  D --> E[Save the result]
  E --> F[Dashboard]
```

The model may invent an id or put the same id in two themes. As shown below, an id is removed once used, and a theme left with no evidence is dropped. This is a generalized example with the same structure as the real code.

```js
// Example: themes is the model output, records are the questions the server sent
function fillFromRecords(themes, records) {
  const left = new Map(records.map((r) => [r.id, r]));
  return themes.flatMap(({ title, ids }) => {
    const rows = [];
    for (const id of ids) {
      if (!left.has(id)) continue; // invented id, or already counted
      rows.push(left.get(id));
      left.delete(id);
    }
    if (!rows.length) return []; // drop themes with no evidence
    const count = rows.reduce((n, r) => n + r.count, 0);
    return [{ title, count, examples: rows.slice(0, 3).map((r) => r.text) }];
  });
}
```

What I gave up is certainty about the text AI writes. The counts come from records, but theme names, summaries, and suggestions are still written by AI. Keeping numbers out of the summary is also only a rule in the prompt. Code can't catch a question placed in the wrong theme either. So the bottom of the screen says the content must be checked before making a decision.

## I spelled out that complaints get their own themes

The first prompt already defined "want" and "complaint". Even so, questions about the same subject were merged into one theme. For example, a question about wanting to connect a domain would meet one about the connection not working.

So I added a rule: even when the subject is the same, questions saying something doesn't work or is inconvenient go into a separate complaint theme. Questions where the visitor pressed "This didn't help" also go to complaints. When I ran the same test questions again, "my site doesn't show up even when I search" moved out of the theme about wanting search visibility and into its own complaint theme.

I also wanted to keep it from proposing features that already exist. I pass the list of help document titles along, and if there is a similar title, the model should suggest making the feature easier to find rather than building a new one. It is guessing from titles alone, so a person still has to check whether the feature is really missing.

## Results are kept so AI isn't called every time

The first version ran only when someone pressed the button, and kept only the last result for each period. Once it was built, a question remained: we can't run AI every time someone wants to look. There was no way to compare with the previous result either.

| | First version | Now |
|---|---|---|
| When it runs | On button press | On button press, plus weekly for the last 30 days |
| Storage | Only the last one per period | All results kept |
| Opening the screen | Last saved result | Latest saved result, with past ones selectable |

I didn't add a separate tab. You pick a past analysis in the same dashboard panel. Opening the screen never calls AI.

I didn't build the automatic run as "run on Monday". That would skip a whole week if the server were down or AI failed on Monday. Instead, every morning it checks whether this week's result exists, and runs only if it doesn't. Below is a generalized example.

```js
// Example: called once every morning
async function weeklyReport() {
  const monday = startOfWeekInKorea(new Date());
  if (await hasReportSince(monday)) return; // done if this week's exists
  await analyzeAndSave(); // a failure saves nothing, so it retries tomorrow
}
```

In tests I moved the clock and confirmed that a failure on Monday is retried on Tuesday, and that after a success it isn't called again until Sunday night. If two people press the button together, both wait for the analysis in progress, so AI is called only once.

## What I checked and what remains

Tests also confirm that when an analysis fails, the previously saved result stays on screen. It is deployed to production, but I haven't yet seen the automatic run happen at its scheduled time, or the quality of themes from real questions.

This analysis does not show total demand. The chatbot doesn't store the text of questions it answered directly from help documents, so those are included only as counts per document. When there are many distinct questions, only the 300 most frequent are analyzed, so rare ones may be left out.

What goes to AI is questions with phone numbers and emails masked, the complaint reasons visitors picked, and counts per document. IPs and anything that identifies a member are not sent. After running it on production questions for a few weeks, I plan to check whether the themes are too broad or too narrow.
