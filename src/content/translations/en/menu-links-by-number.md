---
title: "I dropped rewriting link strings on every menu rename and store menu links by number instead"
description: "Menu links in page content are now stored as a menu number, not an address or a name, and the server turns the number into the current address on each visit. Here is what that bought, what…"
translatedFrom: 2026-12-16
source: obsidian
---

To connect the new editor to the production server, I surveyed how the current server works. One thing stood out. When a menu was renamed, a script searched the saved content and rewrote the old link strings into new ones.

> **Summary**
> Problem: Menu links in content were saved as an address or a name, so renaming a menu meant rewriting saved text as strings.
> Decision: Links store only the menu number, and the server replaces that number with the current address on each visit.
> Cost: The published HTML is not complete on its own. If the visit-time replacement step is missing, the links do not work.

## Menus and pages joined by name

On the current server, subpages are joined to menus by **name**. Nothing prevents two menus from having the same name. And when a name changes, a script finds and rewrites the saved links as strings.

The new editor also has link fields on buttons, cards, feature lists and footer buttons, and I planned to add "pick from menu". I had to decide what to store for the chosen menu.

For this overhaul we had already decided to store new editor pages in a separate table. So the choice was between extending the existing string rewrite script to the new pages or using a different approach.

## Three options

| Stored value | When a menu is renamed | When a menu is deleted | Published HTML |
| --- | --- | --- | --- |
| Current address (`/sub/page.php?...`) | Saved text must be rewritten if the address changes | Broken link | Complete as is |
| Menu name | Saved text must be rewritten, same names get confused | Broken link | Must be replaced at visit time |
| Menu number (`menu:1-123`) | Nothing to rewrite | Link can become plain text at visit time | Must be replaced at visit time |

The `menu:` prefix in the table is a name I changed for this post. The real code uses a different prefix. The `1` or `2` before the number is the menu level. The current server stores level 1 and level 2 menus separately and numbers them separately, so a number alone would be ambiguous.

## Store the number, replace it at visit time

A menu number stays the same even if the name or type changes. With only the number in the link, renaming a menu needs no republish, and the string rewrite script is not needed for new pages.

Turning the number into an address happens on the server at visit time. The server already reads the menus once to draw the header menu, so the plan is to use the same data to replace the numbered links in the content. If the menu is hidden or deleted, the `href` is removed and the text stays.

```mermaid
flowchart LR
  A[Pick a menu in the editor] --> B[Save menu:1-123]
  B --> C[Kept as is in published HTML]
  C --> D[Server reads menus at visit time]
  D --> E{Is the menu visible}
  E -- Yes --> F[Replace with current address]
  E -- No --> G[Remove href and keep text]
```

On the editor side, this is what I built. The link check function accepts only the level 1 or 2 number pattern (it rejects `3-1`, `1-`, `1-1a` and uppercase). The picker saves the number and shows the menu name in the field. If a saved number is not among the current menus, it shows "missing menu". This is simplified from the real code.

```diff
 export function isAllowedHref(raw: string) {
   const value = raw.trim();
   // site paths, https, mailto and tel are accepted by the existing rules
-  return false;
+  // Content menu link. The server replaces it with the menu address at visit time.
+  return /^menu:[12]-\d+$/.test(value);
 }
```

## A gap that showed up while building it

A menu can itself be a "link menu" with an address. If a numbered link goes into that address field, drawing the header would require replacing a number that might point to yet another menu. The editor's link check function was also used for menu addresses, so this value passed straight through.

This gap surfaced while cross-checking the work reports of the AI agents that split the work. I made the function that builds menu addresses reject numbered links, added the same line on both the TypeScript and PHP sides, and added this case to the test that compares results between the two languages. Numbered links are for content only.

## What I gained and what I gave up

What I gained is that renaming is decoupled from content. Changing a name or type leaves saved text untouched, and two menus with the same name cause no confusion. A link to a deleted menu can be left as plain text instead of a broken link.

What I gave up is just as clear. The published HTML alone does not produce working links, so the replacement step must run on every visit. Each request also gets one more regex pass.

Changing a menu's level is now blocked as well. Because level 1 and level 2 numbers are separate, moving a menu to another level changes its number and breaks links to it. When we later let users edit menus in the editor, we decided to block level changes.

What is done so far is the editor side. Saving the number, showing the name, showing missing menus and keeping the number in published HTML are checked with unit tests and Playwright tests. The visit-time replacement on the server has only its rules defined and will be built once the server environment is settled. So I have not yet confirmed links being replaced on an actual visited page.

The next post covers what I learned while keeping the first screen under 400KB.
