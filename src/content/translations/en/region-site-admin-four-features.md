---
title: "I Registered a Region, So Why Does It Show Another Site's Name? Four Features That Let Admins Finish the Job"
description: "Some screens still read a config file even after a region was registered, and the inquiry button saved nothing anywhere. Here are four features that admins can now use without code changes."
translatedFrom: 2026-12-24
source: obsidian
---

"Doesn't registering a region on the admin page create its site automatically?" I could not simply say yes. The address opened, but some screens were showing the name of the main site.

> Problem: Opening a region, taking inquiries and arranging the main page could not be finished from the admin screens alone.
> What I built: Region sites that open on registration, an inquiry inbox, a main page editor, and a video block that updates itself.
> Result: I checked the flows locally and deployed to production. I have not created a new region in production.

## There was a developer between registering and opening

This platform uses one subdomain per region, and region data lives in the DB. But some screens were reading per-region config files in the code instead of the DB. Some regions had such a file and some did not, and a region without one showed the main site's name on the sign-up and password recovery screens, and inherited its description too.

The support center had an inquiry form. You could enter a name and a message and press the submit button, but there was no code to receive and save it. The main page setup only let you change visibility and drag to reorder, and because it was drag only, the order could not be changed by touch or keyboard.

What they had in common was that the screen existed but the job did not go all the way through.

## A region opens once it is registered

Every screen that read a config file now reads the settings in the DB. When a region is created, the address and display name are filled in automatically if left blank, and addresses the platform uses itself, such as `www` and `api`, are rejected. Saving clears the region cache right away, so the new address opens immediately.

The rule for working out a region's name is also in one function now. Before, the site's brand name was used as the region name, so the local news search could come back empty or wrong. Now there is a fixed order.

```ts
// Simplified code
function resolveArea(region) {
  if (isRepresentativeSite(region)) return null;
  return fromConfiguredName(region)      // area name entered by an admin, brand names excluded
    ?? fromManagerAddress(region)        // the manager's province and district
    ?? null;                             // do not guess when unknown
}
```

The last line is what I gave up. When the province is empty, instead of filling in a plausible region, the admin list shows that the province and district are missing. Until an admin fills it in, the local news shows news from the whole country instead of putting that region first. Regions with their own domain still need DNS and certificate work.

## Inquiries have a deletion date from the start

The inquiry form now saves per region, and a region admin sees only their own region's inquiries. The server decides which region it is from the address visited, not from the request body. What gets saved looks roughly like this.

```ts
// Simplified shape
{ regionId, name, phone, content, consentedAt, status: 'PENDING', handledAt: null, deletedAt: null }
```

Since we take names and contact details, the retention period came first. One year after an inquiry is marked done, a job that runs early every morning blanks the name, contact, message and memo. Deleting by hand works the same way. Only the handling record is kept, and it cannot be undone.

I also added a hidden field to filter out bots that fill in forms. A common approach is to pretend to the bot that it succeeded, but we report a failure. If it was a real visitor whose browser autofill filled the hidden field, they would never know their inquiry had disappeared. The cost is that a bot can also tell it was caught.

The retention period counts from the moment an inquiry is marked done. So inquiries that are never marked done stay with no time limit, and admins have to keep on top of them.

## Add, move and preview on the main page

I rebuilt the editor. Each block has a one-line description, and you can choose where to add one, or take it out. Up and down buttons change the order by touch and keyboard as well. Before saving, you can open a preview drawn with the real blocks.

Adding a new block as a developer also starts with one command.

```bash
npm run new:block -- EventSection "이벤트" "진행 중인 이벤트를 보여 줍니다."
```

This command creates an empty block and registers it. The two Korean arguments are the title and description shown to admins. New blocks are hidden by default. Before, they appeared on the main page the moment they were deployed, and now the admin decides when they show.

If you switch regions or refresh without saving, a confirmation appears. I could not block the browser's back button. The router we use has no official way to do it, so I left it as is.

## Nothing to manage in the video block

The goal for the block showing a YouTube channel's latest videos was to leave admins with nothing to do. The server reads the channel's public feed, so new videos and changed titles follow along. These are the only values passed to the page, and all of them are read from YouTube.

```ts
// Simplified shape
{ name, logo, videos: [{ id, title, isShort }] }
```

As requested, this block ships turned on in every region.

In regions that have saved a main page layout, the block is added at the very bottom. This is a choice to keep a deployment from changing the order an admin has set. In exchange, it is less noticeable there, and moving it up has to be done in the editor. Part 16 covers how the feed kept returning 503.

## What I checked and what remains

Locally, I went through creating a region, renaming it, turning it off, turning it on again and deleting it. It was 404 before creation and 200 right after, and 404 again when turned off or deleted. Submitting inquiries and saving the main page were also covered in the full local test run.

Production is deployed. I confirmed that the video API returns 200 and that the inquiry admin API returns 401 when called without logging in. I did not create a new region or submit an inquiry in production, because that would leave real data behind.

Among regions registered earlier, those with an empty province need an admin to fill it in once. Deletion after a year has only been confirmed in tests, and it will be next year before we can see it actually run.
