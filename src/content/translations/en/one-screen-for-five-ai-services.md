---
title: "Five consoles on one screen: fitting five different usage responses into a single schema"
description: "Five AI services with different auth and response shapes normalized into one ServiceUsage schema, with failures returning error codes instead of zero."
translatedFrom: 2026-05-11
source: obsidian
---

"How much did we spend on AI this month?" The team uses five services, and answering that question meant opening five consoles. And each console only shows its own metrics. The total of monthly subscriptions plus usage charges is nowhere.

So I built a dashboard that shows it on one screen. It took 17 days, 59 commits, and 38 deploys, and the result shows the expected spend for next month and the trend per service.

> **Summary**
> Problem: five services with different auth and response formats, and nowhere that shows the total of subscriptions plus extra charges.
> Decision: an adapter per service fills a single `ServiceUsage` schema, and a failed lookup returns an error code instead of zero.
> Result: 5 services, 9 API routes, 37 TS/TSX files at 4,482 lines. The screen draws all of them with the same components, with no per-service branching.

## Questions the consoles cannot answer

Open the services one at a time and this is what you see.

| Service | Visible in the console | Missing from the console |
| --- | --- | --- |
| OpenAI | Org-wide tokens and usage by model, billing history | Total alongside subscription fees |
| Gemini | Token usage by project | An amount combined with other services |
| Cursor | Usage events and request counts per account | The split between what was paid and what it was worth |
| ChatGPT | Workspace usage | The split between code CLI and web usage |
| Figma | Project and file activity | The concept of usage itself |

The units and the meaning of the metrics differ too. Build the screen first and you get five different cards per service, and a summary screen that represents none of them. So I reversed the order. **I fixed the schema before the screen.**

## One schema, ServiceUsage

Every service returns an object of the same shape. Fill only what can be filled and leave the rest empty.

```typescript
export type ServiceId = 'openai' | 'gemini' | 'cursor' | 'figma' | 'chatgpt';

export type ErrorCode =
  | 'NOT_CONFIGURED' | 'INVALID_KEY' | 'SESSION_EXPIRED' | 'SCHEMA_CHANGED'
  | 'RATE_LIMIT' | 'NO_USAGE_API' | 'PLAN_REQUIRED' | 'UNKNOWN';

export interface ServiceUsage {
  service: ServiceId;
  connected: boolean;
  error?: ErrorCode;          // Failure is a value too. An empty array carries no reason
  errorMessage?: string;
  cost: {
    today: number;
    thisMonth: number;
    included: number;      // Value covered by the subscription
    onDemand: number;      // Actual extra charges
    subscription: number;  // Fixed subscription fee per account
  };
  tokens: { input: number; output: number; total: number; limit?: number };
  requests: number;
  models: ModelUsage[];
  dailyHistory: DailyUsage[];   // { date, inputTokens, outputTokens, requests, cost }
  accounts?: AccountUsage[];    // Only services that use several accounts
  figma?: FigmaUsage;           // Only services where the metric is activity, not usage
}
```

With this one schema, the summary cards, service detail, charts, and period selection all use the same data. Adding a service barely changes the screen code. Add one line to the route's service list and write one more adapter.

```typescript
const fetchers = {
  openai: fetchOpenaiUsage,
  gemini: fetchGeminiUsage,
  figma: fetchFigmaUsage,
  chatgpt: fetchChatgptUsage,
} satisfies Record<Exclude<ServiceId, 'cursor'>, (range?: UsageRange) => Promise<ServiceUsage>>;
```

The reason for `satisfies` is to catch a misspelled service name at compile time. Leave out an adapter and it fails right here. If the services grow from five to six, the table is what to look at first, not the screen.

Merging into one schema has a cost. Values with different meanings end up in the same field. Figma has no tokens, so I put the file count in the `tokens` slot. On screen, though, the unit is always shown. Show a number large on its own and the user cannot tell whether it is tokens or a file count.

## Five adapters

The real work of normalization differs per adapter. Even "tokens this month" is obtained in completely different ways.

| Service | Auth | Collection | The tricky part |
| --- | --- | --- | --- |
| OpenAI | Organization admin key | Org usage API, daily buckets, model groups | Pagination and schema mismatches |
| Gemini | Service account or API key | Cloud Monitoring time series or own proxy logs | The two paths can give different values |
| Cursor | Session cookie | Four internal dashboard endpoints, up to 20 pages of 1,000 events | No official API |
| ChatGPT | Session and bearer | Conversation count and daily workspace usage | The CLI and web split |
| Figma | Access token | Activity log, team projects, project files | Activity, not usage |

Take the OpenAI adapter: response validation and error classification are half of it. Longer than the aggregation code.

```typescript
const UsagePageSchema = z.object({
  data: z.array(UsageBucketSchema),
  has_more: z.boolean().optional(),
  next_page: z.string().nullable().optional(),
});

const parsed = UsagePageSchema.safeParse(await response.json());
if (!parsed.success) {
  return emptyUsage('openai', 'SCHEMA_CHANGED', 'The OpenAI Usage API response shape changed.');
}
buckets.push(...parsed.data.data);
page = parsed.data.has_more ? parsed.data.next_page : null;
```

Unofficial paths follow the same rule. A successful parse does not mean the value is right; only values that pass the Zod schema go into the aggregation. A broken schema is returned as a failure, and I never half-trust a response that is half right.

```mermaid
flowchart LR
  A[GET /api/usage/all] --> B[Check memory cache]
  B -->|miss| C[Call 5 adapters]
  C --> D[Normalize to ServiceUsage]
  D --> E[Merge with Redis history by date key]
  E --> F[Store in cache]
  B -->|hit| G[Response]
  F --> G
  G --> H[Summary, detail, charts]
```

## Making failure not look like zero

The most dangerous failure is not an error but **a zero that looks normal**. If a session expired and the lookup failed while the screen shows zero, the user believes they used no AI this month.

So the adapters do not swallow exceptions. On failure they return empty usage carrying an error code and message.

```typescript
export function emptyUsage(
  service: ServiceId,
  error: ErrorCode = 'NOT_CONFIGURED',
  errorMessage = 'API credential is not configured.'
): ServiceUsage {
  return {
    service, connected: false, error, errorMessage,
    cost: { today: 0, thisMonth: 0, included: 0, onDemand: 0, subscription: 0 },
    tokens: { input: 0, output: 0, total: 0 },
    requests: 0, models: [], dailyHistory: [], accounts: [],
  };
}
```

`connected: false` is the key. The screen reads that value first and draws an error instead of zero. I made it look at the state before drawing the number.

| Situation | Code | Screen |
| --- | --- | --- |
| Session expired, no permission | `SESSION_EXPIRED` | Prompt to sign in again on the service card |
| Rate limit | `RATE_LIMIT` | Prompt to retry shortly |
| Response shape changed | `SCHEMA_CHANGED` | Mark that the collector needs checking |
| Network, timeout | `UNKNOWN` | Show the lookup failed |

I settled on eight error codes. What matters is not the count but whether the screen can tell the causes apart. Show only "lookup failed" and the user can do nothing.

## The order of the 17 days

| Period | What I did |
| --- | --- |
| Week 1 | Data source research, OpenAI and Gemini adapters, unified summary screen |
| Week 2 | Cursor and ChatGPT session collection, the extension, account separation |
| Week 3 | Reworking the cost metric definition, Figma activity, tidying error codes |

Looking back, the order was good. Had I built the screen first, every change to the metric definition would have meant rebuilding the screen. With the schema fixed first, changing the definition only meant changing an adapter.

One thing I got wrong from the start: on the screen I treated what was paid and what it was worth as the same "cost". That is the subject of part 3.

The next post is the part that took the most work: collecting two services that have no usage API at all through the browser session.
