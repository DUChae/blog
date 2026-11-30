---
title: "Moving Redis stats to PostgreSQL without double counting"
description: "Moving to our own server meant moving the stats accumulated in Upstash Redis to PostgreSQL. The problem was that Redis held almost no raw events: just cumulative counters and the last 100 log lines, and moving those log lines over as regular events would count events already included in the counters a second time."
translatedFrom: 2026-11-28T11:05:46.106Z
---

Moving to our own server meant moving the stats accumulated in Upstash Redis to PostgreSQL. The problem was that Redis had almost no raw events. All it had were cumulative counters and the last 100 log lines, and moving those recent logs over as regular events would count events that were already in the counters twice.

## What was in Redis

Redis had no per-event records for the whole period. It only had a feedback list, one set of all-time cumulative counters, per-day counters, a visitor set, and a recent log list.

According to the docs, the per-day counters cover 87 days, from May 22 to October 20. The recent log is 100 lines.

These numbers are already sums of events. Once the new server starts recording the same events again, how to combine the old numbers with the new records becomes the core of the design.

## Keep them separate instead of merging

Unpacking the numbers into event rows would mean creating hundreds of fake rows with no filename, no user, and no timestamp. The plan document records this as the reason not to merge.

Instead, the old numbers are preserved as is in two tables. Per-day totals go in `analytics_legacy_daily`, and all-time totals in `analytics_legacy_totals`. The totals table is built to hold exactly one row; below is a trimmed version of the schema.

```sql
CREATE TABLE IF NOT EXISTS analytics_legacy_totals (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  page_views BIGINT NOT NULL DEFAULT 0,
  -- remaining counter columns
);
```

Because `id` only allows `true` and is the primary key, a second row can't be inserted. New events accumulate in `analytics_events`, and queries add the two sources together.

```sql
SELECT days.date,
       COALESCE(l.page_views, 0) + COALESCE(e.page_views, 0) AS page_views
FROM days
LEFT JOIN analytics_legacy_daily l ON l.date = days.date
LEFT JOIN events e ON e.date = days.date
```

All date calculations use UTC. According to a code comment, that's because the Redis counters used UTC dates as keys.

## Show the recent logs, but don't count them

The 100 recent log lines were shown in the dashboard list, so there was a reason to move them. But these events are already included in the legacy counters, so they must not be counted again.

So they go into `analytics_events` with the `is_legacy` flag set. The queries for totals and trends exclude these rows with `WHERE NOT is_legacy`, and the recent log list query has no such condition. In effect, rows in the same table are treated differently depending on the query.

## The migration script

The migration was done with a one-off script. It has two options.

`--dry-run` only reads Redis and prints counts and samples. `--reset` empties the target tables before starting, and is meant only for the final run before real data starts piling up on the new server.

The writes are wrapped in a single transaction. If anything fails partway, it rolls back and prints that nothing was written.

```javascript
await client.query("BEGIN");
try {
  await writePostgres(client, data);
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
}
```

It can be run repeatedly even without `--reset`. Feedback and visitors are skipped with `ON CONFLICT`, per-day and all-time totals are overwritten, and legacy logs are deleted and inserted again.

The Redis-reading side has a few defenses. Upstash parses JSON automatically, so list items can be either strings or objects, and both are accepted.

Items in the wrong format are skipped, and the script prints how many were skipped. `SCAN` can return the same key more than once, so duplicates are filtered out with a set.

## How far the verification went

After the commit, `verify` prints the Redis values and PostgreSQL values side by side. It compares the number of feedback rows, visitors, date keys, and recent logs, plus the six cumulative counters and the number of bytes saved.

Per-day numbers aren't compared one by one; only their count is checked. And because verification runs after the commit, a mismatch is only printed, not rolled back. The script itself notes that if you run it without `--reset`, the PostgreSQL side can be larger because of data from the new server.

## What the historical data lost

The gain is that even with the storage changed, the query functions add the two sources and produce responses of the same shape. Historical stats weren't fabricated, the script was built to write nothing on failure, and a dry run let me read everything ahead of time.

What I gave up is the resolution of the historical data. The old stats are only per-day totals, so they can't be broken down by tool or by user.

The queries also got more complex. Forgetting the `NOT is_legacy` condition when adding a new aggregate query leads to double counting, nothing guards against that, and there are no automated tests.

---

*This post was originally published on Velog on 2026-11-05. Original (Korean): [Redis 통계를 이중 집계 없이 PostgreSQL로 옮기기](https://velog.io/@du-log/redis-to-postgres-legacy-stats)*
