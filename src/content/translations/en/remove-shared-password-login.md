---
title: "Removing the password login leaves its cookies alive for 12 more hours: cutting the admin entrance down to company SSO"
description: "I removed the shared password login I had kept for emergencies. This post covers the old sessions that remain if you only delete the login route, the other feature tied to the password envi…"
translatedFrom: 2026-12-28
source: obsidian
---

In part 19, I added company portal login to the chatbot admin and kept the shared password for emergencies. A week later I was asked to make sure nobody could get in by any route other than the portal. It looks like a matter of deleting one login route, but that alone does not meet the request.

> **Three-line summary**
> Problem: if only the password login route is deleted, session cookies already issued through the password keep working for up to 12 more hours.
> Fix: I reject sessions that don't say who the user is, even when the signature is valid, and the admin address returns 404 to anyone who isn't logged in.
> Result: I confirmed in production that the admin address answers with an empty 404. In exchange, if the portal goes down, nobody can get into the admin either.

## The emergency entrance was the weakest one

The portal login accepts a signed link only once and stores the person's name in the session. The password login let in anyone who knew the password, and people typed their own names. With both entrances open, the change history mixes verified names with unverified ones.

| Option | Gain | Cost |
| --- | --- | --- |
| Keep the password for emergencies | Can get in when the portal is down | A route remains where we don't know who came in |
| Remove the password login | Every login leaves a verified name | When the portal is down, so is the admin |

I removed it, as requested. The visitor-facing chatbot keeps answering when the portal is down. What stops in the meantime is editing answers and reviewing questions.

## I also blocked sessions without a name

Sessions are not stored on the server. They are checked through a cookie with a signed expiry time. A cookie issued through the portal contains the user, and one issued through the password does not. Both are signed with the same key, so even after the login route is gone, an old cookie stays valid until it expires.

So I added one condition to the check. This is generalized example code.

```diff
 // Example: the cookie value is "expiry.user.signature"
 function readSession(cookie) {
   const { expires, user, payload, signature } = parse(cookie);
   if (!sameSignature(signature, sign(payload))) return null;
   if (expires <= Date.now()) return null;
-  return { user: user ? decode(user) : null };
+  if (!user) return null; // a cookie from the old password login
+  return decode(user);
 }
```

Another way is to change the signing key and end every session. With this condition, a deploy ends only the password sessions, and people who came in through the portal can keep working. A test checks that a correctly signed cookie without a user gets a 401.

Since a session always has a name, the screen got smaller too. I removed the "my name" field and the message shown when it was empty. The server now reads the editor's name only from the session.

## Another feature was tied to the password setting

When I searched for the password environment variable, login was not its only use. It was also part of the conditions that decide whether to turn on the admin features and whether to send a question summary every morning.

Had I missed the summary, it could have stopped without an error once someone removed the password from the settings file. Both conditions now check for the portal signing key instead.

Local development also used the password. Instead of adding a development bypass, I documented a command that builds the same kind of link as the portal, using a local signing key. Reducing the entrances to one and then adding a new one for development would mean more places to protect again.

I changed the browser tests' login the same way. One thing needed care. The timestamp is in seconds and a used signature is not accepted again, so if the same person logs in twice within the same second, the second login is rejected. The tests randomize one of the signed values each time so that every signature is different.

## A 404 instead of a guidance screen

At first, people who weren't logged in saw a message asking them to come in through the portal. After seeing the deployed screen, the user said, "Couldn't we just show a 404 instead?" Employees come in through the portal menu, so there is little need to guide someone who opens the address directly.

Now, without a session, everything including the screen files is an empty 404. It also carries `no-store` so it doesn't stay in caches. This is what each situation shows.

| Situation | What appears |
| --- | --- |
| Opening the address without logging in | An empty 404 |
| Coming in through the portal menu | The admin screen |
| The session ends while working | "Your login has ended" and how to get back in |

I kept the last row on purpose. If a 404 suddenly appeared to an employee in the middle of work, it could look like a failure. The 404 makes the screen's existence less obvious. What actually blocks access is the session check described above.

After the deploy, I opened the production address without logging in and confirmed that three paths all returned a 404 with no body. I checked the flow of an employee clicking the portal menu only in browser tests and have not seen it myself in production. It is also still the case that every employee logged in to the portal has the same permissions.
