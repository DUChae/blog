---
title: "I found the admin screens confusing after the manual was done, so I only added to them"
description: "Speaker details could be edited in two places, the speaker profile and the session card, which made the admin screens confusing. The results report and the manual were already written, so I…"
translatedFrom: 2026-12-08
source: obsidian
---

We heard that the speaker and session screens in the admin console were hard to use. Reading the code, I found that the same person's details could be edited in two places. My first plan was to restructure the screens, but the results report and the user manual had already been written.

> Problem. A speaker's name and bio could be edited both in the speaker profile and on each session card, so it was unclear which one reached the site.
> Decision. I kept the existing fields, labels and save logic, and added only four things that connect the two screens (8 files, 112 lines added, 3 removed).
> Year. I kept the value that freezes past years as a constant instead of automating or removing it, and wrote the order of changes into the repository's agent instructions.

## Why the same person lived in two places

Speakers are stored in two layers on this site. The speaker screen holds a person's base profile, and the session screen holds a card for each session, "this person's participation in that year". A card copies the base profile and also keeps its own role, presentation topic and site visibility.

The copy is there for a reason. If someone who took part years ago has since changed organizations, that year's record should still show the old one. So from the sync year onward, saving the base profile writes the same values into the cards again, and cards from earlier years are left alone.

```sql
-- Simplified. Only cards from the sync year onward get the base profile.
UPDATE session_speakers a JOIN sessions s ON s.id = a.session_id
   SET a.name_ko = ?, a.bio_ko = ?, a.photo = ?  -- name, bio, photo, etc.
 WHERE a.speaker_id = ? AND s.year >= profile_sync_from_year();
```

The trouble was on screen. Opening a past session showed name, organization, photo and bio fields again on every card. The speaker screen had its own visibility switch, but what actually decided visibility on the site was the session card. Similar fields also appeared on both sides, such as "position" and "participation role", or "bio" and "bio at the time".

## Three options

| Option | What it means | Catch |
| --- | --- | --- |
| Leave it | Rely on the manual's note that visibility is set on the session card | The confusion stays |
| Add only | Keep fields and labels, add links and tables that connect the two screens | Duplicate fields on past cards stay |
| Restructure | Make profile fields read-only on session cards and rename fields | The written manual no longer matches the screens |

Restructuring was the cleanest. But while the in-console guide pulls button names from language keys and would follow a label change, its sentences describe the current field names and positions. The manual exported to PDF was a fixed document.

## I chose to add only

The test was whether the client had formally asked for a change. If the discomfort came from our side, I would only touch what did not contradict the manual. So I added these four things.

- A link on each session card that opens the speaker's base profile in a new tab
- A table of participating sessions under the speaker edit form (year, session, role, presentation topic, visibility)
- Names listed next to the count in the session list, with hidden cards marked
- When you come from a speaker's participation link, a note saying "showing only sessions with this speaker" and a link to clear it

The last one only exposes behavior that already existed. The speaker filter was set through a hidden input, so the screen gave no sign that the list was filtered.

```diff
 // Session list: the count column now also shows names (simplified)
-<td><?= $p['speaker_count'] ?></td>
+<td>
+  <span class="title"><?= $p['speaker_count'] ?></span>
+  <span class="meta"><?= implode(', ', $sessionSpeakers[$pid]) ?></span>
+</td>
```

I did not change the save functions, the field names the forms submit, or the database. I ran the render smoke tests 14 times in Korean and English, and rendered the edit screens for a speaker with participations and for sessions from this year and a past year, checking that the new table and links were there and no warnings appeared. I shipped it without clicking through it in a browser.

## The year value got the same treatment

While sorting this out, a question about next year came up. If the same speaker returns next year with a new bio, will this year's card be overwritten too? With the current structure it is fine as long as the sync year is raised to the next year first. That freezes this year's cards. Miss that step and they get overwritten.

There were three options here as well. Deriving the year from the latest year that has sessions would remove the chance of missing the step. But creating one session for next year by mistake would freeze this year early, and the project instructions already say not to pick the public year by taking the maximum. Removing the year handling entirely also came up. That would mean either every card follows the profile and past records get overwritten, or every card is frozen and the two-places problem gets worse.

So I kept the constant, and first checked that the public pages do not roll over when the date changes. The public pages read only the hard-coded year, and the date value left in the site config is not read by any code. I wrote the two ordering rules into the repository's agent instructions: raise the sync year before editing profiles for next year, and change the public year last, after all the new cards are in.

## What I gained and what I left

What I gained: the manual still matches the screens. You can move between the two screens through links and see the other side's state from either one. Since the save path was not touched, the risk of saving bad data did not go up.

What I left is just as clear. The name and bio fields on past-year cards are still on the session screen. The similarly named fields are still there. Switching years is still a task where a person has to read the document and follow the order. So the plan is to change it by hand when next year's data arrives, and to do nothing before that.
