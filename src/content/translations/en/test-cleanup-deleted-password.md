---
title: "A test background covered half my screen, and the cleanup script deleted my saved password"
description: "An AI coding tool tested inside a running desktop app and left a background color behind, and its restore script deleted a password I had saved. I followed the records to see why it happene…"
translatedFrom: 2026-12-07
source: obsidian
---

I was building a small character app that lives on top of the Windows taskbar. It is a pet that answers questions in a speech bubble. But every time the pet answered, half of my screen was covered in navy blue.

> **Summary**
> Problem: The pet window, which should be transparent, covered the lower part of the screen. A little later, my saved password was gone too.
> Cause: The AI coding tool ran its tests in a place that shared settings with the app I was using. The safety check stopped only the first script, and the cleanup script after it ran anyway.
> Result: The background was removed right away, and I typed the password in again. Later tests did not paint the window, and did not change the saved password or settings.

## Half the screen turned navy

An AI coding tool wrote this app's code and its test scripts. I set the requirements and was using the pet myself while the work went on.

The pet window fills the width of the screen and is 620px tall. The pet walks left and right and needs room for its bubble, so the window is large. The background is transparent, so you normally can't see the big window. My monitor is 1080px tall, so when the transparency is lost, more than half of it is covered.

When I told the AI the screen was being covered, it knew the cause right away. It was a background it had painted during a test.

## Testing and real use shared the same place

With a transparent window, the bubble is hard to see in a screenshot. So the AI injected a script into the running pet window and painted a navy background.

```js
// Simplified from the real test script
document.documentElement.style.background = "#0c1a2c";
```

There was no line to undo this after the screenshot. The app code was fine. The background stayed only in the window that was open.

The password was deleted for a slightly different reason. To test login, the AI wrote scripts that put in a fake password and then removed it. It also added a safety check that stopped if a value was already saved. But there were two scripts.

```js
// First script. Simplified from the real code
if (status.hasPassword) return "저장된 비밀번호가 있어 중단"; // "Stopped: a password is already saved"
await setSecret("password", "test-pw");

// Second script. Ran without a check
await setSecret("password", ""); // restore
```

Before the scripts ran, I had saved my real password in the pet's settings window. The first script saw that value and stopped correctly. But "stopped" was only a returned string, so the overall job moved on to the next line.

The second script assumed the test value was in there and cleared the password. The output showed "stopped" and "restored" side by side. The same script also overwrote the AI engine order with the default.

## Saved values are now off limits

The background was removed by clearing the value with a script. To keep long answers from taking up much of the screen, the text area inside the bubble now grows only to 220px and scrolls inside.

There was no way to bring the password back, so I typed it in again. After that, testing was split like this.

| What to test | Before | After |
| --- | --- | --- |
| How the screen looks | Paint a background in the live window and capture it | Leave the background alone and capture only the bubble, or capture a separate browser |
| Saved password | Change the value and restore it later | Check only whether it exists |
| Save requests | Point the app settings at a test server | Check outside the app with a copy of the server code |

The UI code also opens in a browser. You replace the bridge object that Tauri injects with a fake one that returns fake responses.

```js
// Simplified from the real code
window.__TAURI_INTERNALS__ = {
  invoke: async (command) => (command === "ask" ? fakeAnswer : null),
};
```

Adding the same check to the cleanup script is another option. But if I save a value right after the check, it could still be deleted. If tests never write to saved values, that gap does not exist.

## The background is gone, and the rule is still a promise

After the background was removed, I read the window's background color back and it was fully transparent. No saved password has been deleted in later tests.

Still, this rule is a promise written in the work log. Nothing forces the test app to use a different storage location. If someone writes values into the live app again, the same thing can happen.

Code named "restore" is also code that changes data. Run without knowing the starting state, it is not a restore but a delete.
