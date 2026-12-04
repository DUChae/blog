---
title: "What does \"cost\" mean on an unlimited plan: why I split value from what was charged"
description: "On an unlimited plan the amount on each usage event is value, not what was charged. Splitting included, on-demand, and subscription, then redefining the metrics."
translatedFrom: 2026-05-27
source: obsidian
---

After all the data was collected, what I thought about longest was not the aggregation code but a word. What does "cost" mean on this screen?

It was simple at first. Each service's usage events carry a dollar amount, and adding them up gives this month's cost. Built that way, Cursor's monthly cost did not match the card statement. The number does not look wrong on screen, so it was the kind of error you only find by checking the bill separately.

> **Summary**
> Problem: on unlimited plans, the amount on a usage event is not what was charged; it is the value of the usage.
> Decision: separate `included` (value covered by the subscription), `onDemand` (actual extra charges), and `subscription` (the fixed fee), and compute the summary as "fixed subscription + extra charges".
> Result: the three metrics on screen and the summary total now use the same definition.

## What is the amount on an unlimited plan

Cursor Pro is a flat fee. Pay a set amount per month and use up to a set limit. But each usage event carries two amounts. One is the **value**: what the request would have cost at list price. The other is what was actually charged at that moment. Inside the unlimited range, value accumulates while the charge stays zero.

Add the value without separating them and this is what you get.

| What you sum | What it appears to be | The truth |
| --- | --- | --- |
| Sum of event value | Total usage value | Not the money to be paid this month |
| Subscription fee | Fixed spend | The same no matter how much is used within the limit |
| Extra charges | The overage | An amount charged independent of value |

Mix the three and the summary number inflates. In a month of heavy use, "spend this month" becomes several times the bill; in a light month it drops below the subscription fee. Neither is true.

## I split it into three

So I split the single cost value into three fields.

| Field | Meaning | Where it is used |
| --- | --- | --- |
| `included` | Value discounted by the subscription benefit | "Subscription value covered" on the detail screen |
| `onDemand` | Amount actually charged beyond the limit | Extra charges in the summary |
| `subscription` | Fixed subscription fee per account | Fixed fee itemization in the summary |

"Expected total spend this month" in the summary is `subscription + onDemand`. Usage value does not go into it. Instead the service detail screen shows the three metrics side by side.

The code that reads the events is short, but which field you use is the whole thing.

```typescript
for (const event of filteredRaw.usageEventsDisplay ?? []) {
  const usage = event.tokenUsage ?? {};
  const valueCents = numberValue(usage.totalCents);     // Value at list price
  const chargedCents = numberValue(event.chargedCents); // Actually charged (0 within the unlimited range)

  totals.cost.included += valueCents - chargedCents;     // The part the subscription covered
  totals.cost.onDemand += chargedCents;                  // Money that really went out
}
totals.cost.subscription = monthlyPrice * accountCount; // One per account
```

I computed `included` as `value - charged` because the service does not give a "discount" value separately. Both values are on the event, so the difference gives it. When an odd event produced a negative difference, I did not clip it to 0; I left it and logged it. A negative value is a signal that the field is being read wrong.

In the daily cost graph, Cursor's cost stays at 0. Drawing "value used that day" as a cost makes it look like a payment happened every day. Consumption is shown on the tokens tab instead.

## When there are several accounts

Each account carries a subscription fee. Three accounts means the fee goes out three times. So the fee itemization card shows the amount per service together with the Cursor account count.

Changing the account selection recomputes every number for that account. You can narrow down with an account → model two-step selection. The definition of the total stays the same. Pick one account and you get that account's `subscription + onDemand`.

## ChatGPT had to separate web and CLI

ChatGPT usage mixes web conversations and code CLI usage. Merge the two and you cannot tell "how many conversations a person had" from "how much code the agent generated".

The daily response had a field distinguishing who used it. Add up usage from the client tagged `CODEX_CLI` separately and subtract it from the total and the web usage remains.

```typescript
const clients = getArray(bucket.clients).map(getObject);
const cli = clients
  .filter((client) => String(client.client_id ?? '') === 'CODEX_CLI')
  .reduce(addUsage, { inputTokens: 0, outputTokens: 0, requests: 0 });

const total = readUsage(bucket.totals ?? bucket);
const web = {
  inputTokens: Math.max(total.inputTokens - cli.inputTokens, 0),
  outputTokens: Math.max(total.outputTokens - cli.outputTokens, 0),
  requests: Math.max(total.requests - cli.requests, 0),
};
```

The problem was that the response field names are not consistent. The same value comes under two names like `uncached_text_input_tokens` and `uncachedTextInputTokens`, and `turns` and `requests` are used interchangeably.

```typescript
function readUsage(value: Record<string, unknown>) {
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    inputTokens:
      num(value.uncached_text_input_tokens ?? value.uncachedTextInputTokens) +
      num(value.cached_text_input_tokens ?? value.cachedTextInputTokens),
    outputTokens: num(value.text_output_tokens ?? value.textOutputTokens ?? value.output_tokens),
    requests: num(value.turns ?? value.requests ?? value.request_count),
  };
}
```

Check the candidate names in order and use whichever is there. If none is, treat it as a schema error rather than 0. Interpreting a vanished field as 0 means a quietly wrong number starts accumulating from that moment.

The subtraction also uses `Math.max` to clip at 0. If the CLI value can be larger than the total, the API response is inconsistent, and showing a negative usage is worse than setting 0 and looking for the cause.

## Figma has no tokens

Figma is not an AI usage service; it is a design tool. Instead of a notion of usage it has activity: the number of projects, the number of files, the number of files created or modified today.

These values go in the tokens slot. On screen, though, the unit is attached. "12,400 tokens" and "12,400 files" are completely different stories. This is the part to be most careful about when merging into one schema. Put different meanings in the same field and the screen has to distinguish them without exception.

## The metric definition comes first

The lesson from this post is not technical. It is that **before writing the aggregation code, write down "what is being counted" in sentences.**

- Total spend this month = fixed subscription + extra charges
- Usage value = amount at list price. Not spend
- Daily cost = based on what was actually charged. Zero on an unlimited plan

Without these three sentences, the same number gets computed differently on two screens. I actually lived in that state for a day and found it by comparing the screens.

The next post is the last one: where this data lives in a serverless environment, and what risk I left behind.
