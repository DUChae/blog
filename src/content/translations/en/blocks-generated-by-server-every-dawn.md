---
title: "Getting the server, not a person, to build blocks every morning before dawn"
description: "To build up a stock of blocks for our in-house web builder, I started with an AI assistant writing the HTML and the server only making the photos. The same day I switched to the server buil…"
translatedFrom: 2026-12-09
source: obsidian
---

In the first version, an AI assistant wrote the block HTML and the production server only filled in the photo slots and saved the result. Later that same day I wondered why the server couldn't just write the HTML and put the photos in the right places itself, so I replaced the whole structure.

> **Summary**
> Problem: I wanted to build up a few blocks a day for our in-house web builder.
> Decision: the server runs the existing generation pipeline itself, and the schedule runs as a loop inside the backend.
> Result: on the first scheduled run, one block was made at 3 a.m. and one at 4 a.m., and the photo URLs used the public address.

## Why stock up on blocks

This tool takes a screenshot or text and produces block HTML that can go into our in-house web builder. To put together homepage drafts for different kinds of businesses quickly, I decided to keep a stock of blocks such as headers, heroes, FAQs and footers.

These were the rules. Colors are picked at random each time but fit the mood, photos are made by AI, and no external CDN is used. No blocks that need a database, such as boards, and only admins can see them. And nothing is generated on my local PC.

## Three options

First I had to decide who makes the blocks and where they live. My local machine had no AI key, so it couldn't make photos.

| Option | How | Catch |
|---|---|---|
| Server makes only the photos | The AI assistant writes the HTML, and an admin-only API on the server makes and saves the photos | The assistant needs a token to call the server API |
| Commit to the repository | Put the HTML and photos in a repository folder through a PR | Making photos needs an AI key on the local machine |
| Server makes everything | The existing generation pipeline makes the block and its photos at each scheduled time | The assistant isn't involved, and quality is the same as current generation output |

I built the first one at first. The assistant left placeholders like `{{image:key}}` in the HTML, and an API on the server made a photo for each slot, converted it to webp and saved it.

## Why I switched to the server making everything

The same day I switched to the third option. After the switch, more code had been deleted than added. The externally called API, the call token, the webp conversion and the placeholder replacement were all gone.

Almost nothing on the server side is new. It runs the generation engine used for screen conversion once with no one at the keyboard, applies the existing post-processing adapter and structure check to the result as they are, and stores it in the database. Only the input changes. It picks a category, a photo topic and business type, a mood, a theme, a layout and a base hue at random, and builds the instructions from them.

```python
# Simplified
def pick_spec(rng):
    category = rng.choice(CATEGORIES)          # 12 kinds: header, hero, FAQ, ...
    topic = rng.choice(list(PHOTO_TOPICS))     # 23 photo topics
    return {
        "category": category,
        "photo_topic": topic,
        "industry": rng.choice(PHOTO_TOPICS[topic][1]),
        "mood": rng.choice(MOODS),
        "hue": rng.randrange(360),
        "theme": rng.choice(THEMES),
        "layout": rng.choice(LAYOUTS),
    }
```

The admin page has a "make one now" button, and only one generation runs at a time. If one is already running, it returns 409.

## Scheduling inside the backend, not with cron

After looking at a few results, I settled on two a day, one an hour starting at 3 a.m. The count had to be changeable from the admin page at any time. I first thought of cron, then compared the two approaches.

| Approach | What it needs |
|---|---|
| Call with curl from the server's crontab | A new secret token for the call and a new API just for the schedule |
| A schedule loop inside the backend | No external token, and the settings ship with the code on deploy |

I went with the loop inside the backend. When the app starts it launches one task, which wakes up 5 seconds after every hour and checks whether it's time to generate. The daily count is read from a settings table in the database, so a change on the admin page applies from the next hour.

```python
# Simplified
KST = timezone(timedelta(hours=9))  # Korea has no daylight saving time

def is_scheduled_hour(hour_kst, daily_count):
    return 3 <= hour_kst < 3 + daily_count

async def run_block_schedule():
    while True:
        now = datetime.now(KST)
        next_hour = (now + timedelta(hours=1)).replace(minute=0, second=5, microsecond=0)
        await asyncio.sleep((next_hour - now).total_seconds())
        try:
            await scheduled_tick(datetime.now(KST))
        except Exception:
            logger.exception("scheduled tick failed")
```

Manual and scheduled generation share the same start function. So if someone pressed the button before dawn and a block is already being made, that run is skipped. The tests check that 19:00 UTC becomes 4 a.m. Korean time and counts as a scheduled hour, and that a count of 0 does nothing.

## Without a request, there was no photo URL

While adding the schedule I found one thing. Generated photos are saved as files on the server, and the block HTML holds each file's absolute URL. When a block is made from the button, that URL is built from the request headers.

```python
def infer_local_asset_base_url(request):
    host = request.headers.get("x-forwarded-host") or request.headers.get("host")
    ...
    return f"{scheme}://{host}"
```

A scheduled run has no request. So it uses a setting instead, but the production server didn't have that setting, and the default was `http://127.0.0.1:7001`. If I had deployed as is, the photo URLs in blocks made before dawn would have pointed at the server itself, and the photos wouldn't have shown in an admin's browser.

```python
# Simplified
async def scheduled_tick(now):
    count = await get_daily_count(DEFAULT_DAILY_COUNT)
    if not is_scheduled_hour(now.astimezone(KST).hour, count):
        return None
    # There is no request, so photo URLs use the configured public address
    return _start(config.LOCAL_ASSET_BASE_URL)
```

Before merging, I added the public address to the production server's environment variables, and after the deploy I checked that the container read the value.

## What I gained and what I gave up

What I gained is simplicity. There is no externally called API, no token and no server crontab. The schedule setting is one row in the database, and the admin page offers anything from off to six a day. On the first scheduled run, one block was made at 3:02 a.m. and one at 4:01 a.m., and I checked in the database that their photo URLs used the public address.

I gave some things up too. If the backend is restarting at the top of the hour, that run is skipped and never caught up. Right now the backend runs as a single process, so this is fine, but with several workers the loop would run in each worker and could generate more than once at the same hour. And since the step where the AI assistant polished the HTML itself is gone, block quality is the same as the generation pipeline's quality. So I'm raising quality by editing the instructions, and the next post covers one problem that came up along the way.
