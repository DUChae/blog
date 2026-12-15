---
title: "The container was healthy but the outside saw 502: three causes stacked up"
description: "I put a chatbot container on an existing deploy server, and the health check passed while the public URL returned 502. This is the record of untangling the Docker network, a 127.0.0.1 in th…"
translatedFrom: 2026-12-03
source: obsidian
---

The container status was healthy, and the health check called from inside the server returned `ok`. But going to the public URL gave a 502. The app was alive, and the proxy in front couldn't find it.

> **Summary**
> Symptom: the container was healthy but the public URL returned 502. After fixing that, widget updates could take up to 4 hours to reach visitors.
> Cause: a different Docker network from the proxy, `127.0.0.1` in the proxy config, a config file that didn't change on reload, and a cache header the CDN overwrote, all stacked together.
> Result: fixed with a network alias, a container-name address, recreating the container, and a CDN cache rule, then checked again from outside.

## What was returning 502

Here's the setup. Visitor requests go through the CDN to the proxy container (Caddy) on the server, and the proxy passes them to the chatbot container. The proxy was already finding the other apps on the same server as `app-name:port`.

```mermaid
flowchart LR
  V[Visitor] --> C[CDN]
  C --> P[Proxy container]
  P -->|app-name:port| A[Chatbot container]
```

Here's what I checked.

| Check | Result |
| --- | --- |
| `docker compose ps` | chatbot container healthy |
| Health check inside the container | `ok` |
| Chatbot container networks | only its own project's default network |
| Request by app name from the proxy container | `bad address` |
| Health check from outside | 502 |

The app was fine, and the app name didn't resolve from the proxy. A 502 means the proxy couldn't reach the backend, so the scope narrowed to the space between the proxy and the app.

## Peeling off the causes one by one

The first was the network. I had already written a config file that attaches the chatbot container to the same Docker network as the proxy, but the code checked out on the server was from a commit before that file existed. So the container sat only on its own network, and its name didn't resolve from the proxy.

The second was the address in the proxy config. It said `reverse_proxy 127.0.0.1:3000`. The proxy is a container too, so `127.0.0.1` inside it is the proxy itself. The chatbot port was only open on the host's `127.0.0.1:3000`, so it could never be reached. There was also a typo in a directive name in the same block.

The third was a config that stayed the same after being fixed. I edited the config file and ran `caddy reload`, and nothing changed. This config file was bind-mounted into the container as a single file, not as a directory. If the editor saves by writing a new file and swapping it in, the container can keep seeing the old file. Once I recreated the container, the fixed config took effect.

## How I fixed it

The network part was solved with a compose file that's added only on the deploy server. Local compose stays as it is, and the server's `.env` sets `COMPOSE_FILE` so the usual commands read both files together.

```yaml
# Example: compose file added only on the deploy server
services:
  app:
    networks:
      default:
      proxy:
        aliases: [chatbot]
networks:
  proxy:
    external: true
    name: ${PROXY_NETWORK:?프록시 컨테이너의 네트워크 이름}
```

Because of `${PROXY_NETWORK:?...}`, if the variable is missing compose stops and shows that message (it reads "the proxy container's network name"). It never quietly creates some other network.

The proxy config now uses the container alias. Behind the CDN, the address the proxy sees is the CDN's. So I also added a line that passes on the real visitor IP header. The domain below is a made-up value.

```diff
 # Example: Caddyfile
 chatbot.example.com {
-	reverse_proxy 127.0.0.1:3000
+	reverse_proxy chatbot:3000 {
+		header_up X-Forwarded-For {header.CF-Connecting-IP}
+	}
 }
```

The reload problem is avoided by changing the order. After editing, I first look at the content inside the container with `docker exec <proxy> cat <config path>`, and if it differs I recreate it with `docker compose up -d --force-recreate`. I wrote this order down in the deployment doc.

## The 502 was gone, but the cache remained

From outside, the health check, the widget script, the admin screen and an AI question all responded. But the widget script's response header looked wrong. The server sends `Cache-Control: no-cache` with an ETag, yet what came back outside was `max-age=14400`.

The CDN's Browser Cache TTL setting was overwriting the server's header. Left alone, even after fixing and deploying the widget, visitors' browsers would keep the old file for up to 4 hours. I created one cache rule that makes only this host "follow the server's headers."

| Item | Rule value |
| --- | --- |
| Condition | Hostname equals the chatbot host |
| Edge TTL | Use the Cache-Control header if present |
| Browser TTL | Respect origin |

## Measuring again from outside

| Check (curl from outside, 2026-12-02) | Before | After |
| --- | --- | --- |
| Health check | 502 | 200 |
| Widget script Cache-Control | `max-age=14400` | `no-cache` |
| Widget script re-request | not checked | 304 via ETag |

I also sent one AI question from outside, and the answer came back in 4.5 seconds. A request from another origin was blocked with 403, and a malformed body with 400.

Looking back, each cause on its own was a common mistake. Stacked together, fixing one still left the 502, which was confusing. This time, sending a request by app name from inside the proxy container is what narrowed the scope right away.
