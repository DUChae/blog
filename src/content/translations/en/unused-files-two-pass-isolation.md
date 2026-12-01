---
title: "I searched for unused files with grep and it flagged 12 flag images"
description: "Before handing over the source, I wanted to remove unused files from the web root, so I searched for references by file name. Some of the first 54 results were files the code uses by buildi…"
translatedFrom: 2026-12-01
source: obsidian
---

Before handing over the source, I decided to clear unused files out of the web root. My first pass was a full-text search by file name, and it found 54 files whose names appeared nowhere. But that list included 12 flag SVGs, and the flags were still showing on the about page.

> Problem. I had to clear unused files out of the web root before the handover.
> Approach. I built candidates with a code search, also checked images against the HTML of 44 live pages, and then moved them out of the web root with `git mv`.
> Result. I moved 75 files (32 images and videos, about 49MB). After the deploy, 18 pages and 247 assets all responded normally.

## Why I moved instead of deleting

The site is PHP server rendering with no build step. Every file in the web root folder opens at a URL. Unused pages and old images were all publicly reachable.

There was risk in the other direction too. If the code builds a file name as a string, a search won't find it. Deleting such a file breaks a page, and image paths stored directly in the production database don't show up in a code search either.

So I decided to move the files to a folder outside the web root instead of deleting them. Moving them with `git mv` while keeping the same subpath makes them disappear from the web, while the history and the files stay intact.

## Filtering twice

I started with the JSON files in the data folder. I compared them against the file names the loader reads and moved 16 JSON files that were never read, plus 2 one-off generator scripts that read those JSON files.

For the remaining files, the first filter was a code search. For each tracked file, I looked for its name in PHP, JS, CSS, JSON, and migration SQL. The 54 results at this stage included things like these.

| Candidate | Actually | Why |
| --- | --- | --- |
| 12 flag SVGs | In use | The code builds `'/images/flags/' . $member['flag'] . '.svg'` |
| 2 privacy policy partials | In use | Built as `'privacy-' . $lang . '.php'` |
| 4 `*_en.json` files | In use | The loader appends a language suffix |
| Test and validation scripts | In use | Tools people run by hand |

The paths are simplified. I removed the files where I confirmed a name-building pattern from the candidates.

Some files went the other way and passed the first search when they shouldn't have. Of 9 main page section partials, 7 had their names only in commented-out `include` lines in `index.php`. The other 2 had common names like `archive` and `notice`, so they matched strings in other files.

I ran the second search after stripping comment lines. I also treated files referenced only by unused files as unused, and repeated until the set stopped growing. Below is a simplified version of that loop.

```python
# Simplified example. strip() removes comment blocks and // lines.
orphan = set(seed)            # start from files that are definitely unused
changed = True
while changed:
    changed = False
    for f in targets - orphan:
        refs = [g for g, text in code.items()
                if g != f and g not in orphan and name_of(f) in strip(text)]
        if not refs:
            orphan.add(f); changed = True
```

This loop turned up 4 more CSS files. They were only loaded through `@import` from an unused `style.css`.

Language files followed a different rule. The site picks its text file by the first segment of the URL path. `/program` and `/forum-venue` now only do a 301 redirect, so text files with those names get loaded but never used.

The last check was the production database. Paths that admins registered aren't in the code, so I downloaded the HTML of 44 live pages and compared image names against it. I decoded URL encoding, HTML entities, and JSON `\u` escapes before comparing, and first checked that the decoding worked using one file name that contained a space. I didn't move any name that appeared on a live page.

## What I checked after moving

Locally, I ran `php -l` on every PHP file, opened 16 pages, and confirmed that none of the 151 assets their rendered HTML requested were missing. After the deploy, all 18 pages returned 200, and the 247 images, CSS, JS, and PDF files those pages requested also responded normally.

Along the way 4 PDFs came back as 404, and the cause was my own checking script. It was encoding URLs that already contained `%20` a second time and requesting `%2520`. Requesting the original URLs again returned 200 for all 4.

I also adjusted the data validation script. It read the JSON files I moved, and it was already failing before the move. After I narrowed it to the remaining KO and EN pairs, it passed.

What I gained is that 75 unused files in the web root no longer open at a URL. I gave something up too. I had no way to check whether an external site links directly to a moved file, and the public pages can't tell me whether an unpublished database row uses one of the moved photos.

## The way back

I split the move into two commits: the JSON files and generator scripts, then the pages and images. If a problem shows up right after pulling on the server, a single `git reset --hard ORIG_HEAD` returns to the state just before the pull. The files themselves remain in the folder outside the web root in the repository, so if just one needs to come back, `git mv` it back.

I learned one more thing while cleaning up. The repository's `.gitignore` had `*.pdf`, so 5 brochure PDFs that the production database points to by path were not in git. 3 of them appear as links on live pages. If I had zipped the source from the repository and handed it over, these files would have been missing.
