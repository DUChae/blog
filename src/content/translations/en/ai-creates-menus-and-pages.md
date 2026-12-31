---
title: "Letting the AI create menus and subpages, without leaving empty menus behind when it fails"
description: "When asked for subpages too, the AI edited only the main page and stopped. This covers why new pages are fully designed before any menu is created, how to take back menus that undo cannot r…"
translatedFrom: 2026-12-31
source: obsidian
---

I asked the AI in our editor to change the mood and build a main page and subpages like a dev blog. I said it could add menus. The only thing that changed was the main page.

> **Summary**
> Problem: The AI could edit only the page that was open, so it could not answer a request to build a site.
> Solution: It proposes new pages, and once the customer agrees, it finishes all the designs before creating any menu.
> Result: A cafe request produced three subpages, and after deployment the create and take-back requests all succeeded.

## One main page is not a site

In [the previous post](/blog/one-pass-ai-design/) I changed the AI to design a whole page at once. But what customers want is a site, not a single page.

Editing a page and creating one are different jobs. Edits happen only inside the browser, so undo brings them back. A new menu adds a row to the server's database. If something stops halfway, a menu with no content can be left behind.

## Nothing is created before the customer agrees

The AI only proposes what to create. Each item appears on its own line in the result window, and the customer unchecks what they do not want.

<img src="/images/vault/ai-new-pages-steps-983aa0da.png" alt="A list of changes where the full page design, two new pages, and a new board each appear on their own line with a checkbox" loading="lazy" />

It proposes at most three pages and two boards at a time. Each page needs its own call to the large model, and the server allows only six calls per request. Boards are created empty, without calling the AI.

## Menus are created after all the designs are done

There were two possible orders: create the menu first and fill it in, or finish the content and then create the menu.

| | Menu first | Design first |
| --- | --- | --- |
| If it stops halfway | An empty menu can remain | Nothing remains |
| If a design fails | The menu has to be deleted | Only that page is not created |
| When the first menu appears | Right away | After every design is done |

I chose to design first. The work that takes long and can fail finishes before anything is left on the server.

```mermaid
flowchart TD
  A[Customer presses apply] --> B[Apply the current page]
  B --> C[Design new pages two at a time]
  C --> D{Designed}
  D -->|Failed| E[Keep the reason in the list]
  D -->|Done| F[Create the menu]
  F --> G[Save the page]
  G -->|Failed| H[Delete the menu just created]
  G -->|Done| I[Add to the list]
```

If saving fails, the menu that was just created is deleted. This is simplified code.

```ts
const { id } = await createMenu({ title, type });
try {
  await savePage(id, sections);
} catch (error) {
  await removeMenus([id]).catch(() => {});
  throw error;
}
```

If the delete request fails too, an empty menu can remain. New menus are created hidden, so visitors do not see it even then.

## What undo cannot remove has its own way back

The first thing to settle was undo. The menu lives on the server, but pressing undo would remove it only from the menu list on screen. The screen and the server would disagree.

So the new menu is written into every entry of the undo history. Undo brings back the design, and the menu stays. Deleting menus has its own button.

<img src="/images/vault/ai-new-pages-list-55b510d3.png" alt="The chat window lists the two newly created pages, each with an open button, and a button below that takes them all back" loading="lazy" />

"Take all back" deletes the menus on the server. They cannot be restored, so it asks once more. The server keeps menus that were already published or edited, and the editor tells the customer their names. The server developer built this request.

## New pages needed their own don'ts

The first "Projects" page made by the real AI had a large notice saying "There are no projects to show right now." The AI that splits the work had passed along the line "if there is no information, leave the list empty." So now it writes text marked as an example instead of an empty notice.

Contact forms and maps are not left to the AI. The editor's ready-made section is added at the end of the page. Whatever colors the AI picks, they are replaced with the site's current colors. If colors differ from page to page, it does not look like one site.

## What I checked and what is left

I ran a request with the real AI twice: change to a cafe mood and create a menu page, a directions page, and a contact page. Creating the three new pages took 118 seconds and 70 seconds, and the cost including the main page was $0.25 and $0.18. I changed the instructions between the two runs, so this is not a comparison under the same conditions.

Automated tests check that no menu is created before the customer agrees, that unchecked pages are not created, that only failed pages can be created again, and that taking back removes everything. After deployment, the server developer confirmed that the design, create, save, and take-back requests all succeeded.

It still cannot edit the content of other existing pages. It also cannot create a new menu together with new submenus under it. I do not know yet whether customers use the results as they are, or how much they edit them. I set the direction and scope of the feature, and an AI coding agent did the implementation.
