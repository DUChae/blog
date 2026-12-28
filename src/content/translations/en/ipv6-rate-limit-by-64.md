---
title: "Blocking one IPv6 address wasn't really a block: counting rate limits and bans by /64"
description: "My chatbot server counted rate limits and bans one IPv6 address at a time. This post covers switching the unit to /64, and how I handled IPv4-mapped addresses, the ban list already in the d…"
translatedFrom: 2026-12-28
source: obsidian
---

I was handed a single IPv6 address and told there had been suspicious access from it. The question that came with it was "should we just block IPv6 entirely at the CDN?" To answer, I opened up how the chatbot server counts IPs, and found that both the rate limits and the admin ban compared the address string as is.

> **Three-line summary**
> Problem: rate limits and bans counted IPv6 one address at a time, but with IPv6 a single device can use a very large number of addresses.
> Fix: in the one place that reads the IP, I shorten IPv6 to its first 64 bits (/64), and limits, bans, and logs all use that value.
> Result: tests confirm that different addresses in the same /64 share the limit and the ban. In exchange, new logs no longer hold the full address.

## "One address" means different things in IPv4 and IPv6

With IPv4, counting one address mostly meant counting one connection. IPv6 usually gives a network a /64, and the device picks the last 64 bits itself. There is also a standard (RFC 8981) for changing those last bits periodically for privacy, so an ordinary visitor's address changes too.

That makes a single address too small a unit for counting limits. Even with a rule of so many requests per day, the count starts over whenever the address changes.

## Block everything, block one, or block the /64

| Option | Gain | Cost |
| --- | --- | --- |
| Block all IPv6 | Simple rule | Also blocks legitimate visitors on IPv6 |
| Block one address | Never blocks anyone else | Once the last bits change, the ban is as good as gone |
| Block by /64 | Counts by something close to a connection | People on the same /64 share the limit |

I chose /64. Several people in the same office or home end up sharing a limit, but that is the same condition as sharing one router on IPv4.

## I shortened it where it is read, not everywhere it is compared

The IP is used in several places: the rate limits for each feature, the admin ban, the logs, and the list of exceptions that skip the limits. Missing even one would leave the units out of step, so I made the function that reads the IP from the request return the shortened value from the start.

Below is example code that generalizes the same approach.

```ts
import { isIPv6 } from "node:net";

function countingUnit(address: string): string {
  // IPv4 that arrives in IPv6 form
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return mapped[1];
  if (!isIPv6(address)) return address;

  const [left, right] = address
    .split("::")
    .map((part) => (part ? part.split(":") : []));
  const zeros = right
    ? Array(8 - left.length - right.length).fill("0")
    : [];
  const groups = [...left, ...zeros, ...(right ?? [])].slice(0, 4);
  return groups.map((g) => parseInt(g, 16).toString(16)).join(":") + "::/64";
}
```

The part to look at first is the two lines at the top. When a Node server accepts IPv4 and IPv6 together, an IPv4 visitor can show up as `::ffff:192.0.2.1`. Treat that as IPv6 and keep only the first 64 bits, and you get all zeros, so **every IPv4 visitor is merged into one person.** An attempt to fix the limit would put everyone over it, so this case has to be filtered out first.

The notation also has to be made uniform. `2001:0db8::1` and `2001:db8:0:0::1` are the same address but different strings. I fill in the omitted zeros and clean up uppercase letters and leading zeros before comparing.

## Two ways of handling values already stored

If only the code changes, entries banned earlier by full address no longer match the new unit. The ban is quietly lifted, with no error. So the server converts the ban list to the new unit when it starts, and merges entries that were in the same /64.

I did not change the old access logs, because rewriting logs cannot be undone. Instead, the admin screen uses the shortened value only when it checks whether something is banned. Picking a full address from an old log bans its /64, and the same address can lift it.

There is one thing to watch when rolling back. The old code does not recognize the converted ban list, so after going back to the previous version those entries have to be banned again.

## What I gained and what I gave up

I left tests that check whether two addresses in the same /64 share a limit, whether the neighboring /64 is counted separately, and whether banning a /64 also bans other addresses inside it. I also confirmed that an old list of full addresses is merged at startup. I have not measured the effect in production.

What I gave up is the full address. New logs only go down to the /64, so devices on the same connection cannot be told apart. I chose to have the admin list collapse into one row even when the address keeps changing.

The answer to the original question was "don't block all of it, block the /64." A CDN block rule can be written in the same unit.
