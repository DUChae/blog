---
title: "I made the AI ask back when you only say \"change the opening hours\", and edit only the parts you picked"
description: "I added asking back, picking on the page, and editing part contents to the page editing AI. This covers what it asks and does not ask, how changes outside the picked parts are blocked, wher…"
translatedFrom: 2026-12-28
source: obsidian
---

The editor has a feature where you ask in words and the AI edits a section or the page. But when I reviewed the feature, there was no way for it to handle "change the opening hours". It could not ask what the hours were, and the opening hours part was locked so that the AI could only move it.

> **Summary**
> Problem: The AI could not ask about facts it did not know, and there was no way to point at several places to edit.
> Solution: It asks back only about facts, targets and positions. The editor drops changes outside the picked parts. Addresses and links are accepted only if they are in what the customer wrote.
> Result: 32 browser tests passed with a fake AI for development. I have not yet measured whether a real model asks at the right times, and it is not connected to the production server.

## The rule was the obstacle, not the AI

The earlier rule was "do not ask back". Most design requests are about taste, so showing drafts to choose from is better than asking. If you say "make it feel premium" and get "what kind of premium?" back, that is hard to answer.

Facts are different. Opening hours, addresses and phone numbers are values the AI must not guess. If plausible hours go up on a website, a customer may go to a closed shop.

Places were hard to put into words too. On a page with five buttons, pressing one is faster than writing "the button on the right in the second row". There was a picking screen, but it could pick only one place.

## What I built

### It asks about facts, not about taste

First I decided what it should ask. It asks only about the left side of this table, and makes the right side without asking.

| Asks | Makes it without asking |
| --- | --- |
| A fact is missing: "change the opening hours" | Taste: "premium", "pretty" |
| Several targets: "change the button color" with five buttons | Only one target, or clear from the request |
| The position changes the result a lot: "add this photo" | There is a fitting place, as in "add a reviews section" |

This is the asking screen in the test app. The question was made by the fake AI.

<img src="/images/vault/ai-ask-hours-9777fa97.png" alt="The AI panel asks from what time to what time after a request to change the opening hours, and shows answer buttons" loading="lazy" />

It asks one thing at a time, and at most twice per request. After that it does what it can and lists the rest under "못 한 일" (could not do). If it could keep asking, answering could take longer than making the request.

The "알아서 해 주세요" (you decide) button appears only when it asks about a target or a position. It is not there for facts. Opening hours filled in by guessing are likely to be wrong opening hours.

I gave something up here. With a limit of two questions, a request that is missing three things cannot be finished in one go.

### The editor drops anything outside the picked parts

You can now press up to five places on the page to pick them. You can pick not only sections but also parts such as headings, text, opening hours and maps. When it asks where a photo should go, you answer by pressing the line between sections.

<img src="/images/vault/ai-pick-many-6d952727.png" alt="Two places on the page, a heading and a text, are marked as picked, with a done button at the top" loading="lazy" />

The AI is also told "edit only these". But an instruction is not enough. The result must not change even if the AI breaks it, so the editor checks each returned command. This is simplified code.

```ts
// Edit only the picked places. Picking a section also picks the parts inside it.
const outside = (command) => {
  if (!picked.size) return false;
  if (command.do === "editPart")
    return !picked.has(command.part) && !picked.has(sectionOf(command.part));
  if ("id" in command) return !picked.has(command.id);
  return true; // site-wide commands such as theme or menu
};
```

The last line mattered. The first version blocked site settings only when the customer had picked places beforehand. If they picked while answering the AI's question, the theme could have changed. A review found this, and now both ways of picking go through the same check.

Dropped changes are not thrown away silently. The reason is written down. In this screen only the heading and the text were picked, and the fake AI was deliberately made to change another section and the theme as well.

<img src="/images/vault/ai-pick-only-result-132d3dac.png" alt="The result window shows the current and changed page side by side, with two lines saying a change was dropped because it was not a picked place" loading="lazy" />

In exchange, if you keep places picked and say "and change the overall color too", the color does not change. You have to clear the picks and ask again. I chose to keep the promise that only the picked places change.

### Addresses and links are accepted only as written

Opening hours, maps, contact forms, tables and social links had been locked to the AI. When these parts are wrong, it is the information that is wrong, not the design. Now the lock opens only when that single part is being edited. It is still locked when a whole section is edited.

For a map address or a social link, the code checks that the value is in what the customer wrote. It removes spaces and searches the request, the answers and the earlier requests.

```ts
// Simplified code
const squeeze = (text) => text.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
const wrote = (asked, value) => squeeze(asked).includes(squeeze(value));

if (address !== before.address && !wrote(asked, address)) reject("address");
```

This check filters out made-up addresses, but it is not complete. It only looks at whether the value is contained, so an address that was copied only in part passes. If you write "해운대구" (Haeundae-gu, a district) and only "대구" (Daegu, a different city) goes in, it is not caught.

I could not use the same method for opening hours. A customer writes "ten in the morning" and the part stores `10:00`. So instead of blocking, the result window lists the changed days before and after, so that a person sees them before applying.

### For menus, only names, order and hiding

I let the AI rename menus, reorder them within the same level, and hide them. I did not let it create or delete them.

The test was whether it can be undone. What the AI does should go back with a single undo, but creating a menu makes a new menu on the server the moment it is pressed. Undo cannot remove it. Deleting can lose the pages attached to that menu.

When asked, it does not just say no. It shows an "페이지 목록 열기" (open page list) button, which takes you to the place where you can do it yourself.

## What I checked and what is left

| Check | Result |
| --- | --- |
| 32 AI-related browser tests | All passed (local Chromium, fake AI) |
| Static bundle for the editor's first screen | 343.4KB, not increased by this change |

The tests check "if the AI answers like this, the editor does this". Whether a real model asks only when it should is a separate question, and I have not measured it yet. If it keeps asking things it does not need to, I will have to change the wording of the rules.

The server side is left too. A question and its answer count as one use together with the first request, and there are 15 minutes to think about the answer. These rules are written in the document for the server developer, and they are not on the production server yet.

I decided the direction and how much to hand over, and AI agents did the implementation.
