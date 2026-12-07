---
title: "Why I pulled my new-tab dashboard out of the browser and onto the taskbar"
description: "My dashboard only lived in a browser new tab, and asking an AI meant switching windows to paste text. I built a pet above the taskbar to remove both steps. Here is what it does and what I g…"
translatedFrom: 2026-12-07
source: obsidian
---

My personal dashboard lives in a browser new tab. Today's schedule, to-dos, work I handed off, AI requests, and dev news sit in cards, and I look at it several times a day. But I have to open a new tab to see it.

While I am writing code or mail in another window, that screen is not there. Opening a new tab to check the next meeting and coming back to my work repeated several times a day. Asking an AI was the same. Open one more window, copy the question or the text, paste it, and carry the answer back.

So I moved the dashboard out of the new tab and onto the taskbar. In the shape of a pet.

> **Summary**
> Background: The dashboard could only be seen in a new tab, and during work every schedule check and AI question meant moving between windows.
> Decision: I built a transparent overlay pet above the Windows taskbar with Tauri, and attached dashboard lookups, local CLI calls, memos, and calendar entries to that one pet.
> Result: Schedules and alerts come as speech bubbles without opening a tab, and questions, translations, summaries, and reply drafts happen without switching windows. The price is Windows and a logged-in WSL.

## A screen you could only see by opening a tab

The dashboard is a new-tab page served by a Cloudflare Worker. You sign in with a password, and most of the data is read-only JSON. It works well as a screen that shows what I need at a glance.

The problem is that I have to go to that screen. The screen does not come to me. If I list the small things I repeat during work, they share one shape.

| What I was doing | What it took every time |
| --- | --- |
| Checking the next meeting | Open a new tab, check, close it |
| Checking new mail | Open the mail app or a new tab |
| Drafting a reply to an English email | Open an AI window, copy the body, paste it |
| Summarizing a long text | Copy it into an AI window, bring the summary back |

All of it is "open another window, copy, come back." None of it is hard. There is just a lot of back and forth.

## Why the taskbar

The taskbar stays at the bottom of the screen no matter which window is open. A pet just above it is within reach on the same screen as the work I am doing. No window switching, and no new tab.

There are only a few places a pet can live. I compared what each one costs.

| Option | Good | Catch |
| --- | --- | --- |
| New-tab dashboard | Already exists, plenty of room | Only visible inside a browser window |
| Tray icon app | Does not cover the screen | You have to click to bring up its window. Still a window switch |
| Desktop widget | Always in the same spot | Hidden behind other windows |
| Wrapping it in an installed desktop app | Simple setup | Could not put it above the taskbar or make it draggable |
| Transparent overlay above the taskbar | Always on top, does not cover the screen, clicks pass through to the window below | You handle the transparent window and click-through yourself |

I chose the last one. A window above the taskbar has to hold three things: stay above other windows, cover nothing except the character and the bubble, and let a click on the empty area fall through to the window below.

So the pet is a frameless transparent Tauri window with `alwaysOnTop` and `skipTaskbar` on, docked across the bottom of the work area. It is 620px tall. It is large because the pet walks around and needs room for the bubble, and the background is transparent, so you normally cannot see it.

Click-through is done by changing the extended window style directly, not with Tauri's `set_ignore_cursor_events`. That function rewrites the style block and drops `WS_EX_TOOLWINDOW`, and without that value the pet window shows up in Alt+Tab. The page reports the rectangles the character and bubble occupy, and the Rust side checks the cursor against them every 30ms, turning `WS_EX_TRANSPARENT` on and off.

## What the pet does

The pet does more than answer questions. The features it actually has fall into six groups.

| Feature | What it does | Why it was decided this way |
| --- | --- | --- |
| Dashboard lookup | Answers "today's schedule," "this week," or "what happened to the work I handed off" in a bubble | No AI call for an answer that already exists |
| AI questions | Sends anything not in the dashboard to the Claude Code or Codex CLI logged in on WSL | Uses the subscription I already pay for, with no API key billing |
| Copied text | Translates and summarizes copied text and drafts replies | The most repeated work in my day |
| Handing off | Posts a YouTube link to the dashboard's "ask AI" queue | Long jobs go to a scheduled worker instead of tying up the pet |
| Recording | Writes a one-line memo into the vault and adds calendar events and company tasks | Finishes the job by voice instead of opening an app |
| Alerts | New mail, meetings about to start, finished hand-offs, pending approvals, and usage limits arrive as bubbles | So I do not have to open the mail app or a new tab |

### The order behind one click

Commands aimed at the pet are understood before any AI is involved. The order goes like this.

```mermaid
flowchart LR
  Q[Type a question] --> M{Is it a memo}
  M -->|Yes| Memo[Write a line in the vault]
  M -->|No| Y{Is it a YouTube link}
  Y -->|Yes| Queue[Queue it on the dashboard]
  Y -->|No| D{Is it a schedule or task}
  D -->|Yes| Draft[Show a form, then save]
  D -->|No| Dash{Is it in the dashboard}
  Dash -->|Yes| Answer[Answer in the bubble]
  Dash -->|No| CLI[Claude Code or Codex in WSL]
  CLI --> Answer
```

"Memo buy milk" becomes a timestamped line in that day's memo file in the vault. "Add a dentist appointment tomorrow at 3" pulls out the title, date, and time, shows them in a form first, and saves to the calendar when I confirm. "Add fix the banner to my tasks by Friday" goes to the company task list.

Dashboard lookup does not call an AI. It finds a section word like schedule, to-do, hand-off, or dev news, plus a date word like today or this week, then filters items by the remaining words with particles and filler removed. A question that names a section and nothing else, like "what is on today," has "nothing" as a correct answer when the list is empty. A question with no section word, like "what is react," only scans the dashboard when it has two or more meaningful words, and goes to the AI if nothing matches.

When it does go to the AI, engines are tried in priority order. Before calling one, the pet reads that engine's remaining limits and skips it if a blocking limit is used up, because calling a subscription at its cap can mean extra charges. If a call fails, the next engine is tried, and if all of them fail, the reasons from each are collected into one message.

Answers have to fit a small bubble, so ordinary questions are asked for five sentences or fewer in plain text. Within the same conversation, follow-ups are accepted for 10 minutes, up to five of them.

### Copied text is handled differently

Copied text is not sent to an AI the moment it is pasted. Pressing "copied text" shows the character count and the first 300 characters, and nothing leaves until I press translate, summarize, or draft a reply. Up to 8,000 characters are accepted.

Web tools are off in that conversation. Text from mail or a web page contains sentences I did not write, and some of them can be instructions, such as "send this content somewhere." Translating, summarizing, and drafting a reply do not need search. Post 3 is about a hole in that rule.

## The whole structure

```mermaid
flowchart TB
  subgraph Win[Windows app]
    UI[Bubble UI in React]
    Core[Tauri and Rust]
  end
  UI --> Core
  Core --> Dash[Dashboard JSON]
  Core --> Wsl[WSL]
  Wsl --> Claude[Claude Code]
  Wsl --> Codex[Codex]
  Core --> Google[Gmail and Calendar]
  Core --> Imap[Naver Mail over IMAP]
```

The UI is React and TypeScript, and the window, alerts, and commands are handled by the Rust side of Tauri. The character is SVG parts layered and moved with CSS animations instead of images. It looks different per state: walking, breathing, napping, typing on a laptop while thinking, startled by an alert, dangling while dragged. Its eyes follow the cursor, and it types along when I type. It reads only the time of input, never which keys.

There is a reason the AI calls go through WSL. The app is built for Windows, but my Claude Code and Codex logins live on the WSL side. So it calls the CLIs through `wsl.exe` from an empty folder, and passes the question on standard input rather than the command line, so a command hidden in the question cannot run.

Before the call it clears environment variables like `ANTHROPIC_API_KEY`. If a key is left in place, the call can be billed as API usage instead of the subscription. The only tools allowed are web search and opening pages; nothing for reading files or running commands. A call that has not answered within 240 seconds counts as a failure.

Each engine can have several accounts. An added account signs in under `~/.config/desktop-pet/<engine>-<number>`, so it does not touch the default account my terminal uses. Switching accounts in the settings window shows that account's remaining limits right away.

Secrets are not kept in a settings file. The dashboard password, the Google client secret and token, and the Naver application password go into Windows Credential Manager. The settings file holds only things like the address and intervals.

## What I gained and what I gave up

| What I was doing | Before | After |
| --- | --- | --- |
| Checking today's schedule | Open a new tab | Click the pet on the taskbar |
| Replying to an English email | Copy the body into an AI window | Hand the copied text to the pet |
| An unfamiliar question | Open a browser, search, organize | Type it into the pet |
| Adding a memo or event | Open an app and type it | One line to the pet |

What I gained is fewer round trips. The schedule and alerts arrive without a new tab, and translations, summaries, and reply drafts arrive without changing windows. After 7am it tells me once a day what is on today, what is due, and how much unread mail I have, and at 17:50 on weekdays it sums up what I finished, what is overdue, and the first event of the next workday.

What I gave up is just as clear.

- It is Windows only. The app does not compile anywhere else, and pinning the window above the taskbar uses the Windows API.
- It requires WSL. If the CLIs are not logged in there, the AI features are empty. Only the default distribution is supported.
- Alerts are not real-time push. The pet checks on an interval, two minutes by default, and warns about a meeting 10 minutes before it starts.
- A conversation that includes copied text cannot search the web until it ends. After a summary, asking "how much is this product now" means starting a new conversation.
- Ordinary answers are capped at five sentences, and copied text at 8,000 characters. Longer output needs another tool.
- If both engines are at their limits, the pet cannot answer. It can only tell me the limit is used up.
- The transparent window has to be large, so when the transparency drops it covers a lot of the screen. That is post 2.
- Lowering how often the pet draws at rest saved CPU, but its idle motion is a little choppy. That is post 4.
- Settings and logins are per PC. A new PC means connecting everything again in the settings window.

## What this series covers

This first post stays with why the pet exists and what went into it. From post 2 on, each piece takes one problem I actually ran into.

- Post 2: The transparent window lost its transparency, covered half the screen, and the cleanup script fixing it deleted a saved password. This is how testing and real use were split.
- Post 3: In a conversation that started from copied text, web tools came back on from the sixth follow-up. The fix made the marker carry over to the next turn.
- Post 4: The pet that looked like it was resting used 23% of one core. Lowering the draw rate at rest brought it to 4 to 8.5%.

Next is the story of the pet window covering half the screen, and the script that deleted a saved password while fixing it.
