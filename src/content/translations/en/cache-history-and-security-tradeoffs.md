---
title: "Where sessions and 500 days of history go in a serverless setup: cache, snapshot, and security tradeoffs"
description: "Serverless has no disk and the APIs give only today. Why Upstash Redis REST, the cache TTLs, merging 500 days of history, and the security gaps I left open."
translatedFrom: 2026-05-27
source: obsidian
---

Once sessions and usage are collected, the next question is storage. A serverless environment has no persistent file system. The process itself can be new for every request. Yet the session has to be there for the next request, and the usage history needs months of accumulation.

This post covers where data lives, the cache, history merging, and the security work this project left undone. The last item is not a boast but a to-do list.

> **Summary**
> Choice: sessions and history in Upstash Redis REST, with lookup results cached in process memory.
> Rule: TTLs split at 300 seconds for services that change often and 60 seconds for the activity-based Figma.
> Limitation: there is no access control, and the sync secret still lives in the extension bundle.

## Why Redis REST

| Option | Judgment |
| --- | --- |
| Relational DB | Sessions and daily history are all key-value lookups. Schema and migration cost is bigger |
| Server files | They do not survive to the next request in serverless |
| Redis REST | It talks over HTTP, so the burden of connection pools and cold starts is small |

The shape of the stored data is simple. A session is one key per service, history is a value per service and date. There is nothing to query by relation, so there was no place to use a relational DB's strength.

Using Redis brought its own limits. Finding a service's account sessions scans the keys, so more accounts means more cost and latency.

```typescript
// KEYS is used to find per-account keys. Past a few dozen accounts this has to move to SCAN.
const keys = await redis.keys(`session:${service}:*`);
const values = await Promise.all(keys.map((key) => redis.get(key)));
const sessions = values
  .map((value) => syncedSessionSchema.safeParse(value))
  .filter((parsed) => parsed.success)
  .map((parsed) => parsed.data);
```

History merging is not atomic either, so two requests arriving at once make the last write win. At the current scale it is not a problem, but it is the first place to fix when this widens to the whole team.

## What the cache TTLs are split by

Calling an external API on every request is slow and hits rate limits. So lookup results are cached in process memory. One `Map` was enough, no library.

```typescript
const store = new Map<string, { data: unknown; expiresAt: number }>();

export function getCache<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry || Date.now() > entry.expiresAt) return null;   // An expired value counts as absent
  return entry.data as T;
}

export function setCache(key: string, data: unknown, ttlSeconds = 300): void {
  store.set(key, { data, expiresAt: Date.now() + ttlSeconds * 1000 });
}
```

The TTL differs per service.

| Target | TTL | Reason |
| --- | --- | --- |
| Usage for regular services | 300 seconds | The dashboard refreshes every 5 minutes, so anything shorter is pointless |
| Figma activity | 60 seconds | File activity is expensive to look up and does not change often |
| Manual refresh | Clear the cache | The user explicitly asked for fresh values |

Putting the period in the cache key matters too. Cursor and Figma take a lookup range, so a different range is a different key. Without the range in the key, yesterday's 7-day chart appears as is in today's 30-day request.

```typescript
const cacheKey = ['cursor', 'figma', 'chatgpt'].includes(service)
  ? `${service}:${range.startDate ?? 'default'}:${range.endDate ?? 'default'}`
  : service;
```

The client also refetches every 5 minutes. Leaving the tab open still limits server calls to one per 5 minutes.

A cache trades accuracy for speed. I judged that a number 5 minutes old is not a problem on this screen. But if the cache makes a value look frozen, users take it for a fault, so manual refresh clears the cache.

## Turning today-only APIs into 500 days of history

How far back each service can be queried differs. Some give only today, and yesterday's response never comes back. Left alone, the daily trend breaks every day.

So lookup results are merged into storage keyed by date, keeping the last 500 days.

```typescript
const key = `usage:history:v1:${service}`;
const stored = (await redis.get(key)) ?? [];
const byDate = new Map(stored.map((row: DailyUsage) => [row.date, row]));

for (const row of incoming) {
  const hasValue = row.requests || row.inputTokens || row.outputTokens || row.cost;
  if (hasValue) byDate.set(row.date, row);   // A day aggregated as 0 does not overwrite the existing record
}

const merged = [...byDate.values()]
  .sort((a, b) => a.date.localeCompare(b.date))
  .slice(-500);                              // Past 500 days, drop from the oldest
await redis.set(key, merged);
```

There are two merge rules.

- **A zero does not overwrite an existing record.** Overwrite a day that has not been aggregated yet with 0, and that day's real value is lost later.
- **A corrected value does overwrite.** If the service fixes a value later, the fix is right.

```mermaid
flowchart TD
  A[Adapter response] --> B[Extract values by date]
  B --> C{Value is 0?}
  C -->|yes| D[Keep the existing history]
  C -->|no| E[Merge into history]
  D --> F[Keep only the last 500 days]
  E --> F
  F --> G[Daily trend for the screen]
```

The write does not wait for the response. It is fired with `void` and the merged result goes straight back to the screen. A failed write must not fail the lookup. Failures are logged, though, so a state where history stops accumulating is noticeable.

The limit is clear too. The past before the first lookup is not filled in. History accumulates from the day the dashboard is first opened. That is a limit I accept, since I cannot create what the API does not give.

## Services that need a snapshot

Figma has to be asked "how many were added today". The API gives only the current state, not the delta.

So once a day I store the set of projects and files. The next day I compare against the same set to compute the number of files created or modified and the change. The time basis is Korean time. Computed in UTC, activity before 9 a.m. rolls into the previous day.

```typescript
const kstOffset = 9 * 60 * 60 * 1000;
const isToday = (iso: string, today: string) =>
  new Date(new Date(iso).getTime() + kstOffset).toISOString().slice(0, 10) === today;
```

Unlike the history, this snapshot carries that day's whole state. It uses more space but holds exactly the information needed to compute the change. Only 30 snapshots are kept. The retention differs from the history (500 days) because comparing a change needs only the previous value.

## What I left undone

Let me write it honestly. This project still has these problems.

| Remaining problem | Why it matters | Next step |
| --- | --- | --- |
| No access control on the dashboard | Anyone who knows the URL can see usage and cost | Login or IP restriction |
| Sync secret inside the extension bundle | The `PLASMO_PUBLIC_` value is inlined in the build and can be pulled out of the extension | Move the secret behind a proxy API and remove the logs |
| Dependence on unofficial endpoints | If they change without notice, collection stops | Schema contract tests and alerts |
| Accumulation of Gemini proxy logs | It relies on the serverless file system, so accumulation is not guaranteed in the deployed environment | Move to external storage |
| No automated tests | Schema changes are discovered after deploy | Unit tests per adapter |

Missing access control is what I regret most. Being an internal tool, it started from the premise that "nobody knows the URL", but that is an assumption, not security. Usage and cost show where the company spends its money, so this is the hole to close first in the next step.

The extension secret is the same kind of problem. The server compares `x-sync-secret` exactly, but the people who know that value have it in the extension bundle. There is authentication, but the boundary is wide. I decided not to distribute this tool to the team while these two remain unfixed.

## Closing the series

Three decisions run through the four posts.

1. **I fixed the schema first.** Building the screen first would have left five different cards per service.
2. **I did not hide failure.** A failed lookup shows an error code, not zero.
3. **I defined what the metrics mean in sentences.** Without settling whether "cost" is value or what was charged, the screen quietly shows the wrong number.

17 days, 59 commits, 38 deploys, 9 API routes. The numbers are not large, but the value of this structure is that adding one more service next time means one adapter and a few schema fields.

Finally, this dashboard was built for a single user. There are no effect metrics like money saved or number of users. Producing those numbers starts with access control and logs, and that is the next to-do.
