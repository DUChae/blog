---
title: "I gave our shared block library an answer to 'who deleted this?' and a way back to the old editor"
description: "Anyone signed in could delete a block, but nothing recorded who did it, and blocks made as part JSON could not be put into the old editor. Here is how I built an activity log and a copy-as-…"
translatedFrom: 2026-12-21
source: obsidian
---

Anyone who is signed in can reserve, delete, or mark blocks as processed in the block library. But when a block disappeared, there was no way to tell who had deleted it. The server did not store that.

> **Summary**
> Problem: nothing recorded who deleted a block or cancelled a reservation, and part JSON blocks could not go into the old editor.
> What I built: an activity log you can filter by person and search, and a button that converts a JSON block to HTML for the old editor and copies it.
> Result: no new table and no AI calls. After the deploy, 24 reservations by 5 people showed up right away, and all 12 JSON blocks in production converted to HTML.

## Many people used it, but it was built as if for one

The library started as an admin-only screen. Later I opened it to everyone and added time slot reservations, but the screen showed only the reservations for the coming night. Past reservations were piling up in the database with people's names, and there was nowhere to see them.

Other actions were worse off. Deleting, marking as processed, cancelling a reservation, and changing the daily count only checked that you were signed in, then threw away who you were. I have no record of anyone deleting the wrong block. But if it had happened, I could not have answered the question.

The other gap was the flip side of the change in part 23. Once the generator started writing part JSON first, those blocks could be used only in the new editor. Putting one into a page made with the old editor needs HTML, and there was no button to get it out.

## Activity log: I did not add a table

I put an activity log under the reservation board. You can pick a person or search by word, and it shows who did what and when, newest first. This is a screenshot taken with fake data.

<img src="/images/vault/block-library-activity-log-98f99f7e.png" alt="block-library-activity-log" loading="lazy" />

A new table for the log was an option, but it turned out there was already an `events` table that records sign-ins and code generation. It had columns for the user, type, details (JSON), and time, so I used it as is and only decided that the type names start with `block_`.

Reservations already live in their own table, so I did not move them. The server returns the two lists separately, and the screen merges them by time. That is why reservations made before the deploy show up too.

| What you see | Where it is read from | Are pre-deploy entries visible |
|---|---|---|
| Reservations | Reservations table | Yes |
| Cancelled reservations, deletions, processed marks, overwriting the original, daily count changes | `events` table | No |

For deletion, the order mattered. The title cannot be read once the block is gone, so I read it before deleting and record it only if the deletion succeeds. This is simplified code.

```diff
 async def remove_block(block_id, request):
-    _require_user(request)
+    user = _require_user(request)
+    block = await get_block(block_id)   # the title is gone after the delete
     found = await delete_block(block_id)
     if not found:
         raise HTTPException(status_code=404)
+    await record_event("block_delete", user,
+                       detail={"blockId": block_id, "title": block["title"]})
```

If recording fails, the deletion is not rolled back. The recording function writes the error to the server log and moves on. So this list is for looking up who did something, not an audit log that guarantees nothing is missing.

## Copy as HTML: I did not ask the AI again

Next to each JSON block I added a button that copies it for the old editor. Press it and an HTML block lands on the clipboard.

The HTML was already being made. The new editor's render file outputs HTML and CSS when it draws a preview. That output can go into the adapter I was already using for HTML blocks. The flow looks like this.

```mermaid
flowchart LR
    A[Part JSON] --> B[Editor render file]
    B --> C[HTML and CSS]
    C --> D[Fix tags that end up outside the block and short photo URLs]
    D --> E[Adapter confines the styles]
    E --> F[Clipboard]
```

Simply joining the pieces was not enough. When I looked at the converted output, a tag that preloads the photo sat outside the block, and `role="main"`, which a page should have only once, was inside the block. Photo URLs were short, like `/local-assets/...`, and would break when pasted into another site. I remove the first two and add the server address to the URLs.

The converted HTML is not saved to the library. If the same block existed twice, editing only one of them would make the two drift apart. The JSON is the original, and the HTML is a copy you take when you need it.

I gave some things up for that. HTML does not carry the information "this is a card part", so the new editor cannot edit it part by part. Colors are fixed to the default theme values, and editing the original does not change pages where the block is already pasted.

## What I checked and what is left

I checked the activity log queries on a temporary PostgreSQL, then looked again at the production database after the deploy, reading only. For the HTML copy, I took screenshots of the original and the converted version and compared the pixels.

| Check | Method | Result |
|---|---|---|
| Reading past reservations | Production database, read only | 24 reservations, 5 people |
| Original vs. HTML appearance | 2 example blocks, 1200px and 375px wide | No differing pixels |
| Survives the old editor | Put the block into the editor file and edited a title | Styles and photo kept |
| Converting production blocks | 12 JSON blocks, structure check | All 12 passed |

Passing the structure check did not mean everything behaved the same. When I looked at production blocks in a browser again, the effect that fades a section in as you scroll was gone in the copied HTML. The content is visible from the start. The effect's CSS is written against a class on the `html` element, and once the adapter confined the styles to the block, those rules no longer matched. I made just that condition look outside the block again, and checked in a browser that all 6 effects, the slider, and the gallery behave like the original.

A block with a contact form sends its contents to an address on the new editor's site. Pasted into a site made with the old editor, it may look the same but never deliver the inquiry. That one is still left to fix.

I have not pasted one into a real site yet. The site's own CSS can affect the block, so I cannot stretch the matching screenshots to cover that case.

Filtering the block list by "reserved by" has a limit too. Blocks store only the name of the person who reserved them, so two people with the same name get mixed together. The activity log tells them apart by account ID. Admin-only actions, generating right away and exporting, are not recorded.
