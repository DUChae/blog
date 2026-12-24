---
title: "The Order Was Canceled but the Money Was Not Refunded: Why Refund Confirmation Comes First"
description: "When an admin canceled a paid order, the stock came back but the money stayed where it was. This is how I settled the order of steps, lost responses, and what to leave to people when adding…"
translatedFrom: 2026-12-24
source: obsidian
---

When an admin canceled a paid order, only the stock came back. The refund had to be made separately in the PG (payment gateway) console, but nothing on the order screen said so.

> Problem: Canceling a paid order did not trigger a refund at the PG.
> Decision: Cancel the order only after the refund is confirmed. When we cannot be sure, leave the order as it is or hand it to a person.
> Result: Tests with fake PG responses covered lost responses, simultaneous cancels and partial refunds. I have not made a refund through the real PG.

## Canceling and refunding were separate

In part 12, which dealt with payment approval and order cancellation overlapping, I brought the ways of returning stock down to one. At that point I left admin cancellation as something that only returned stock.

This time it started again from a question: "Is it standard for a paid order to be refunded automatically when it is canceled?" For orders that have not shipped, we decided to handle the cancel and the refund together.

The hard part was not the refund API call itself. Our DB and the PG cannot share one transaction, so there are moments when only one of them has succeeded. I had to decide which side would be allowed to be wrong first.

## Three ways to order the steps

Comparing the possible orders by what a failure looks like gives this.

| Approach | If it fails midway |
|---|---|
| Cancel the order, then request the refund | Money is left on a canceled order. On screen it looks finished. |
| Queue the refund request and process it later | It is settled eventually, but it needs a new "refund pending" state, a retry job and failure alerts. |
| Confirm the refund, then cancel the order | A refunded order looks paid for a while. Canceling again settles it. |

I chose the third. When it fails, the order stays "not canceled yet," so the admin can notice. The first makes a wrong state look finished. The second needs a new state and a retry job, which makes it far bigger than this change.

## No confirmation, no cancellation

One cancel request goes through the steps below. The branch to look at is what happens when no response arrives.

```mermaid
sequenceDiagram
  participant A as Admin
  participant S as Server
  participant P as PG
  A->>S: Cancel order
  S->>P: Look up payment
  P-->>S: Remaining amount
  S->>P: Request refund (idempotency key)
  alt Refund completed response
    P-->>S: Fully canceled
  else Timeout, 5xx
    S->>P: Look up payment again
    P-->>S: Current state
  end
  alt Full cancellation confirmed
    S->>S: Change order, payment state and stock in one transaction
    S-->>A: Canceled
  else Not confirmed
    S-->>A: 503, order unchanged
  end
```

It mattered that the first step is a lookup and not a refund. If the refund went through and only the response was lost, the lookup shows a fully canceled payment when the admin cancels again. Then we settle just the order, with no refund request.

Simplified, the refund part looks like this.

```ts
// Simplified code
const refund = await requestPg(`/${key}/cancel`, body, idempotencyKey);
if (refund.ok && isFullyCanceled(refund.result)) return refund.result;

// If the response is odd, ask again instead of guessing the outcome
const check = await requestPg(`/${key}`);
if (check.ok && isFullyCanceled(check.result)) return check.result;

if (isDefinitelyRejected(refund)) throw refundRejected();
throw refundUnknown(); // 503, order unchanged
```

The amount is never taken from the request. The order number, payment key and total reported by the PG must match our order, and if there was a partial cancel, the remaining amount plus the canceled amount must add up to the total. If anything is off, there is no automatic refund.

The idempotency key is made from the order number and the time the order was last modified. A retry of an unknown outcome uses the same key, so the PG recognizes it as the same request. If the PG rejects it, or if we get an error and a second lookup shows the refund did not complete, we change the modified time so that the next attempt uses a new key. If we kept the same key, a temporary rejection could be replayed.

## Deciding what not to automate

Orders that have started shipping, virtual accounts that have received a deposit, and orders whose amounts do not match the PG are left out of automatic refunds. A paid virtual account needs separate details of the account to refund to.

For these orders the screen shows the reason and the amount, and the admin can cancel only after checking a box saying they refunded it themselves. Who confirmed it and when is kept on the order. Before the button is pressed, the refund method and amount are shown in advance.

There was a trap in manual refunds. If the PG's payment completed notification arrives again for an order that was refunded by hand, the earlier logic sees "a payment came in on a canceled order" and sends a cancel to the PG. If the money has already been returned by bank transfer, this was a path that could pay out twice, so we now do not send it when there is a manual refund record.

A gap in the opposite direction came out of review. An order whose approval response was lost is unpaid on our side, but the PG may hold the money. So even an order that looks unpaid is checked with the PG before it is canceled, and if there is a payment, it goes to the refund steps.

## What I gained and what I gave up

We avoided the order of steps that leaves money on a canceled order. If a response is lost, the admin can press the same button once more, and even if it is pressed twice at the same time, the refund request and the stock return happen only once. These behaviors are pinned by tests that use fake PG responses.

In exchange, when the PG is down, admins cannot cancel paid orders automatically. One cancel calls the PG two or three times, so the response is slower by that much. A manual refund relies on the admin's confirmation, and the server cannot verify that the money was really sent.

The per-order lock works only within one server. If we grow to several, the design is that the idempotency key and the PG's remaining amount prevent double refunds, and conditional updates prevent stock from being returned twice. I have not tested it with several servers.

I have not checked it against the real PG yet either. I could not find in the documentation what final state comes back when the remainder of a partially canceled payment is canceled, so the code accepts every possible value. The next thing to do is to make a payment and cancel it with test keys.
