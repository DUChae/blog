---
title: "I added a block to the Caddyfile, but Caddy never saw it: two bind mount traps on a shared server"
description: "I got stuck twice while putting the capture service on a server where other services already run. A folder appeared where the config file should be, and the reverse proxy never saw the conf…"
translatedFrom: 2026-12-02
source: obsidian
---

I appended a new site block to the end of the reverse proxy config, got `Valid configuration` from the config check, and reloaded. But requests to the new address got a 525 from Cloudflare. The proxy logs did not have a single line about that domain.

> **Summary**
> Problem: A root-owned folder appeared where the config file should be, and the proxy container did not see the block I appended.
> Cause: Both happen when you bind mount a single file. A missing file gets created as a folder, and a mounted file stays fixed to the file that was there when it was first mounted.
> Result: I removed the folder, created the file before starting, and restarted the proxy container. After that, the result image came back as `200 image/webp` from the public address.

## The setup on a shared server

At the end of part 5 I said the next step was to check everything on the production server once it was decided. The server turned out to be a VPS where several services already run with Docker Compose. Ports 80 and 443 are taken by one proxy container (I'll call it `edge-proxy` here), which has one block per site and gets certificates automatically. The domains go through a Cloudflare proxy in front.

So on the capture service side I did not change the compose file and only added one override file for this server. It attaches the API container to the proxy's Docker network under an alias.

```yaml
# compose.override.yml (this server only, simplified)
services:
  api:
    networks:
      default:
      web:
        aliases: [capture-api]
networks:
  web:
    external: true
```

`127.0.0.1:8080` on the host was already used by another service, so I moved the port for checks inside the server to `18080`. Outside requests go from the proxy straight to the network alias.

```mermaid
flowchart LR
  C[Calling server] --> CF[Cloudflare]
  CF --> P[edge-proxy container]
  P -->|web network, capture-api:8080| A[API container]
  A --> W[Worker and queue DB]
```

## First: there was a folder where the config file should be

When I copied the example config on the server, I got this error.

```text
cp: cannot create regular file 'config.json/config.example.json': Permission denied
```

That means `config.json` is a folder, not a file. This service's compose file mounts the config file into the container as read only.

```yaml
volumes:
  - ${CONFIG_FILE:-./config.json}:/run/config/config.json:ro
```

With the short volume syntax, compose creates a folder at the host path if nothing is there. It looks like `docker compose up` ran once before the config file was created. The Docker daemon made the folder, so a normal account could not write inside it. I did not actually print the folder's owner.

This server has a policy of avoiding sudo where possible. So I took the containers down and removed the folder with a one-off container that mounts the same directory.

```sh
docker compose down
docker run --rm -v "$PWD:/d" alpine rmdir /d/config.json
```

After creating the file first and starting again, a request that still had the example placeholder in the key field got a 401 from the API. That means it read the config and was checking the key.

## Second: the proxy did not see the block I appended

Inside the server, capturing worked end to end. The result file also came back as `200 image/webp` from `127.0.0.1:18080`. What was left was adding a site block to the proxy. The proxy config is a single Caddyfile on the host mounted into the container, so I appended to it instead of using an editor.

```sh
cat >> /srv/edge/Caddyfile <<'EOF'
capture.example.com {
        log
        reverse_proxy capture-api:8080
}
EOF
docker exec edge-proxy caddy validate --config /etc/caddy/Caddyfile
docker exec edge-proxy caddy reload --config /etc/caddy/Caddyfile
```

The check passed and the reload had no errors. But outside requests got 525. That code means Cloudflare could not complete a TLS connection with the origin server. I thought the proxy might still be getting a certificate for the new domain, so I searched the logs for the domain, but there was nothing.

So I looked at the file directly inside the container.

```sh
docker exec edge-proxy grep -n 'capture' /etc/caddy/Caddyfile   # no result
```

The block was in the host file but not in the same path inside the container. That is also why the earlier `validate` passed. It checked the old file the container was seeing.

## Cause: a file bind mount keeps seeing the file it first mounted

When you bind mount a single file, the container sees the file that was mounted at that time, not the path. Some editors save by writing a new file and renaming it over the original. `sed -i` works the same way. When that happens, the path on the host points to the new file, but the container keeps seeing the old one.

The `>>` I used this time does not replace the file. It writes to the end of the same file. Since the block still did not show up, the reasonable explanation is that someone had saved this Caddyfile in a replacing way before. I did not compare inodes directly, so this part is an explanation that fits what I observed.

## Fix: restart the container, and look inside the container first

Restarting the container mounts the bind mount again.

```sh
docker restart edge-proxy
docker exec edge-proxy grep -n 'capture' /etc/caddy/Caddyfile   # 72:capture.example.com {
```

This time the block was there, and a moment later the result file came back from the public address.

| Check | Before restart | After restart |
| --- | --- | --- |
| Search for the block in the Caddyfile inside the container | No result | Found on line 72 |
| Request the result file over public HTTPS | 525 | `200 image/webp` |

I measured with `curl -w '%{http_code} %{content_type}'` on the server.

The restart had a cost. The proxy also serves other sites, so they drop for a moment too. Also, if the container had been seeing an old file, there could have been other edits in the host file that were never applied. The restart applies those edits all at once. So right after the restart I requested the other sites one by one, and all of them got responses from their services (200, 302, 404) with no 502 or 525.

## Result and what's left

I added two steps, in order, to the deployment doc. Start compose only after the config file exists. Before reloading the proxy, check with `docker exec` that the block shows up in the file inside the container, and restart if it doesn't.

I also checked the proxy timeout I left open in part 5. This proxy does not set a response timeout, and Cloudflare in front waits about 100 seconds. The 90 second wait fits inside that, but with only 10 seconds to spare.

The root fix would be to mount a folder instead of a file, so new content shows up no matter how an editor saves. But this proxy config is shared with other services, so I did not change it this time.
