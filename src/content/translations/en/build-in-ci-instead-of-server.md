---
title: "Building on the server took down other services"
description: "My first deploy script ran git pull on the server and built the Docker image there. Other services ran on the same server, and when the build used up all the memory, they stopped too. This post covers how the build ended up moving to CI."
translatedFrom: 2026-11-28T11:09:21.778Z
---

My first deploy script ran `git pull` on the server and built the Docker image on the server. Other services were running on the same server, and when the build used up all the memory, those services stopped too. This post covers how the build ended up moving to CI.

## The first deploy script

The first version was short. It pulls the latest code, uses the short commit hash as the tag, builds the image on the server, and swaps the container. Names are replaced with placeholder values and trimmed.

```bash
git pull --ff-only
export IMAGE_TAG="$(git rev-parse --short HEAD)"

docker compose -f compose.prod.yaml build app
docker tag "app:${IMAGE_TAG}" app:local
docker compose -f compose.prod.yaml up -d
```

Because the tag was the commit hash, rollback was easy from the start. Specify the previous tag and restart only the app container, and you're back without a rebuild. That property holds throughout what follows.

## First, a step to remove old images

The first thing I fixed was disk space. According to the commit message, each deploy left behind an image of about 400MB, the shared server's disk filled up, and the server's Postgres stopped.

The fix was a cleanup step of about ten lines at the end of the deploy.

```bash
docker images app --format '{{.Tag}}' \
  | grep -vxE "local|${IMAGE_TAG}" \
  | tail -n +2 \
  | xargs -r -I{} docker rmi "app:{}" || true
```

`docker images` lists newest first. Excluding the current deploy and the `local` tag, it keeps the most recent of the rest and deletes everything else. That leaves just two on the server, the current version and the previous one, so rollback stays possible.

## Then the build moved off the server

The day after adding disk cleanup, I moved the build off the server. The reason is in the comment at the top of the workflow: running `next build` on the server runs out of memory and takes down other services on the same server.

When something is pushed to `main`, the workflow builds the image and pushes it to GHCR. There are two tags, the full commit hash and `latest`, and the build cache uses the Actions cache.

```yaml
- uses: docker/build-push-action@v6
  with:
    context: .
    push: true
    tags: |
      ghcr.io/<owner>/<image>:${{ github.sha }}
      ghcr.io/<owner>/<image>:latest
    cache-from: type=gha
    cache-to: type=gha,mode=max
```

The reason the tag changed from the short hash to the full hash is in a comment: the server's deploy script finds the same tag with `git rev-parse HEAD`.

## The server only pulls and runs

On the server, the script dropped the build step and switched to `docker pull`. Right after a merge, the Actions build may not have finished yet, so it waits for the image to appear, retrying every 20 seconds up to 30 times.

```bash
for attempt in $(seq 1 30); do
  if out="$(docker pull -q "${IMAGE}:${IMAGE_TAG}" 2>&1)"; then break; fi
  if grep -qiE "denied|unauthorized" <<<"$out"; then
    echo "$out" >&2; exit 1      # a login problem won't resolve by waiting
  fi
  sleep 20
done
```

A permission error won't go away by waiting, so it stops right away and tells you to log in once on the server. Rollback works the same way: set `IMAGE_TAG` to the full hash of the previous commit and restart only the app container.

## What I got in exchange for independence

The gain is that the build step is gone from the server. The memory-heavy work moved off the server. I didn't measure how much memory usage actually dropped, though.

What I gave up is the independence of the server being able to deploy on its own. Deploys now need GitHub Actions and GHCR to be up, and right after a merge there can be a wait of up to 10 minutes. The server has to stay logged in with a token that has registry read access, and if the image build fails, the deploy script waits and then ends in failure.

Rollback range is limited too. Only the current and previous versions stay on the server, so going back further means pulling from the registry again, assuming the image is still there.

---

*This post was originally published on Velog on 2026-11-05. Original (Korean): [서버에서 빌드하다 다른 서비스가 멈췄다](https://velog.io/@du-log/build-in-ci-instead-of-server)*
