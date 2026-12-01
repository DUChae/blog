---
title: "With number, 28% of US rows would have printed a different amount string"
description: "If you compute unrounded settlement amounts with the JavaScript number type, 20,254 of 72,083 US rows in September get a different result string. I checked, on September data, why the payou…"
translatedFrom: 2026-11-30
source: obsidian
---

One of the settlement rules was "amounts are not rounded." US rows need 10% withholding tax taken out, so revenue gets multiplied by 0.9. Multiply with the JavaScript `number` type and `1.1 * 0.9` comes out as `0.9900000000000001` (the amount examples in this post are made-up values).

> **Summary**
> Problem: When amounts are written out unrounded, computing them with `number` adds floating-point trailing digits to the result string.
> Fix: The step 5 payout calculation uses a small decimal module that holds each value as a `BigInt` integer plus a decimal scale.
> Result: Of 72,083 US rows in the September neighboring-rights ad file, the 20,254 rows that would have come out differently with `number` keep their original digits (measured on local September data).

## Why unrounded amounts are a problem

The payout calculation appends columns to each row of the source CSV. US rows get the amount after withholding tax, Art Track and Sound Recording rows get the amount minus the 11.47% performance royalty, and every row gets the amount converted to won.

With rounding, `toFixed` could hide the trailing digits. But the rule says no rounding, so the result had to be written as is, and then binary floating-point error shows up directly in the file.

I counted how often this happens in the September data.

| Target | Rows |
| --- | --- |
| US rows in `1_neighboring_daily_ad.csv` (excluding zero amounts) | 72,083 |
| Rows where `String(Number(v) * 0.9)` differs from the decimal result | 20,254 |

Measurement: I read the September 2026 delivery file and compared the result strings of both methods row by row. Of the 20,254 rows, 20,252 picked up trailing digits and 2 came out in exponent notation (like `1e-7`).

In terms of money, the difference is tiny. Summing the 571,913 Partner Revenue rows in the same file with `number` and with decimals differed by 0.000000001037 dollars. The problem isn't the amount. It's that the string written in the file differs from the value you get when you check it by hand.

## The options

| Option | Catch |
| --- | --- |
| Compute with `number` and cut with `toFixed` | Conflicts with the no-rounding rule |
| Convert to fixed-scale integers | Source amounts mix 3 to 12 decimal places, and each rate multiplication increases the digits needed |
| Add a decimal library | One more dependency |
| Represent decimals directly with `BigInt` | You have to write and verify the operations yourself |

The current code uses the last option. It only needs five operations, add, subtract, multiply, divide, and format, so the whole module is 81 lines.

## One value as two integers

A value is represented as `units / 10^scale`. `1.1` is `{ units: 11n, scale: 1 }`. Multiplication is just multiplying the integers and adding the scales, so no error creeps in. Below is a shortened version of the real code.

```ts
// value = units / 10^scale
export function multiply(left: Decimal, right: Decimal): Decimal {
  return { units: left.units * right.units, scale: left.scale + right.scale };
}

const AFTER_WITHHOLDING_RATE = decimal("0.9");
// with number, this would be revenue * 0.9
const net = country === "US" ? multiply(revenue, AFTER_WITHHOLDING_RATE) : revenue;
```

Input is read straight from the string. It accepts the thousands separators Excel adds and exponent notation like `1.2E-5`. A blank cell is 0, and anything that isn't a number raises an error with the row number. Output only strips trailing zeros and never rounds.

Division is the one operation that can't be exact. A quotient that doesn't divide evenly is truncated below 18 decimal places. Division is used only in the Shorts distribution.

## Multiply first in the Shorts distribution

Shorts revenue is the post-withholding total split by each track's share of Engaged Views. If you compute the share first and then multiply, the revenue gets multiplied by a share already truncated at 18 digits, and the error grows. So revenue and Engaged Views are multiplied first, with a single division at the end.

```ts
const share = divide(engagedViews, totalViews); // share written to the file
// Multiplying by a truncated share increases the error, so compute revenue × Engaged Views first, then divide.
// with share first, this would be multiply(totalRevenue, share)
const amount = divide(multiply(totalRevenue, engagedViews), totalViews);
```

I summed the distributed amounts from the September data and compared them to the original total.

| Method | Gap between distributed sum and original total (USD) |
| --- | --- |
| `number`, multiplying by share | 0.0000000003666 |
| Decimal, share first | 0.0000000000374 |
| Decimal, multiply first | 0.0000000000000136 |

Measurement: I split the September 2026 Shorts revenue total across the 90,384 usage rows for the target countries.

## What I got and what I gave up

What I got is a file you can check. Given the source amount and the rate, you get the same string, and the totals in the settlement summary are the row values added up as they are.

The costs are clear too. I have to carry my own arithmetic module, and division still truncates at 18 digits, so the Shorts distribution total is very slightly smaller than the original total. Also, if the recipient opens the CSV in Excel, Excel only handles numbers up to 15 significant digits, so the long digits in the file can look shorter on screen.
