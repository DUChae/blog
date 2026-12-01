---
title: "서버에서 빌드하다 다른 서비스가 멈췄다"
description: "처음 만든 배포 스크립트는 서버에서 git pull을 하고 서버에서 도커 이미지를 빌드했습니다. 같은 서버에 다른 서비스가 같이 돌고 있었고, 빌드가 메모리를 다 쓰면 그 서비스들까지 멈췄습니다. 이 글은 빌드를 CI로 옮기기까지의 과정입니다.\n\n첫 번째 배포 스크립트\n\n처음 버전은 짧았습니다. 최신 코드를 받아 짧은 커밋 해시를 태그로 정하고, 서버에서 ..."
date: 2026-11-05T03:03:09.401Z
updatedDate: 2026-11-28T11:09:21.778Z
tags: ["CI/CD", "Docker", "GitHub Actions", "배포"]
draft: false
source: manual
category: "트러블슈팅·회고"
series: "미디어 최적화 서비스 구축기"
seriesOrder: 5
---

처음 만든 배포 스크립트는 서버에서 `git pull`을 하고 서버에서 도커 이미지를 빌드했습니다. 같은 서버에 다른 서비스가 같이 돌고 있었고, 빌드가 메모리를 다 쓰면 그 서비스들까지 멈췄습니다. 이 글은 빌드를 CI로 옮기기까지의 과정입니다.

## 첫 번째 배포 스크립트

처음 버전은 짧았습니다. 최신 코드를 받아 짧은 커밋 해시를 태그로 정하고, 서버에서 이미지를 빌드해 컨테이너를 바꿉니다. 이름은 가상 값으로 바꿔 줄였습니다.

```bash
git pull --ff-only
export IMAGE_TAG="$(git rev-parse --short HEAD)"

docker compose -f compose.prod.yaml build app
docker tag "app:${IMAGE_TAG}" app:local
docker compose -f compose.prod.yaml up -d
```

태그를 커밋 해시로 둔 덕에 롤백은 처음부터 쉬웠습니다. 이전 태그를 지정해서 앱 컨테이너만 다시 띄우면 재빌드 없이 돌아갑니다. 이 성질은 뒤에서도 유지됩니다.

## 예전 이미지를 지우는 단계를 먼저 붙였다

먼저 고친 것은 디스크였습니다. 커밋 메시지에 따르면 배포마다 약 400MB짜리 이미지가 남아 공용 서버의 디스크가 가득 찼고, 서버의 Postgres가 멈췄습니다.

해결은 열 줄 정도의 정리 단계를 배포 끝에 붙이는 것이었습니다.

```bash
docker images app --format '{{.Tag}}' \
  | grep -vxE "local|${IMAGE_TAG}" \
  | tail -n +2 \
  | xargs -r -I{} docker rmi "app:{}" || true
```

`docker images`는 최신 순으로 나열합니다. 현재 배포와 `local` 태그를 빼고 나머지 중 가장 최근 하나를 남긴 채 모두 지웁니다. 그러면 현재 버전과 직전 버전, 이렇게 두 개만 서버에 남아서 롤백이 계속 가능합니다.

## 이어서 빌드를 서버 밖으로 옮겼다

디스크 정리를 붙인 다음 날, 빌드를 서버 밖으로 옮겼습니다. 이유는 워크플로 맨 위 주석에 있습니다. 서버에서 `next build`를 돌리면 메모리가 모자라 같은 서버의 다른 서비스까지 멈춘다는 것입니다.

워크플로는 `main`에 푸시되면 이미지를 빌드해 GHCR에 올립니다. 태그는 커밋 해시 전체와 `latest` 두 개이고, 빌드 캐시는 Actions 캐시를 씁니다.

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

태그가 짧은 해시에서 전체 해시로 바뀐 이유는 주석에 있습니다. 서버의 배포 스크립트가 `git rev-parse HEAD`로 같은 태그를 찾기 때문입니다.

## 서버는 받아서 실행만 한다

서버 쪽 스크립트는 빌드 단계를 지우고 `docker pull`로 바뀌었습니다. 머지 직후에는 Actions 빌드가 아직 끝나지 않았을 수 있어서, 이미지가 올라올 때까지 20초 간격으로 최대 30번 기다립니다.

```bash
for attempt in $(seq 1 30); do
  if out="$(docker pull -q "${IMAGE}:${IMAGE_TAG}" 2>&1)"; then break; fi
  if grep -qiE "denied|unauthorized" <<<"$out"; then
    echo "$out" >&2; exit 1      # 로그인 문제는 기다려도 안 풀린다
  fi
  sleep 20
done
```

권한 오류는 기다려도 풀리지 않으므로 바로 멈추고 서버에서 한 번 로그인하라고 안내합니다. 롤백 방법은 같습니다. 이전 커밋의 전체 해시를 `IMAGE_TAG`로 지정해 앱 컨테이너만 다시 띄웁니다.

## 독립성 대신 얻은 것

얻은 것은 서버에서 빌드 단계가 사라졌다는 점입니다. 메모리를 쓰는 작업이 서버 밖으로 나갔습니다. 다만 메모리 사용량이 실제로 얼마나 줄었는지는 측정하지 않았습니다.

포기한 것은 서버 혼자 배포할 수 있다는 독립성입니다. 이제 배포는 GitHub Actions와 GHCR이 살아 있어야 하고, 병합 직후에는 최대 10분을 기다릴 수 있습니다. 서버에는 레지스트리 읽기 권한이 있는 토큰으로 로그인해 둬야 하고, 이미지 빌드가 실패하면 배포 스크립트는 기다리다 실패로 끝납니다.

롤백 범위도 제한됩니다. 서버에는 현재와 직전 버전만 남으므로 그보다 오래된 버전으로 돌아가려면 레지스트리에서 다시 받아야 합니다. 레지스트리에 이미지가 남아 있다는 전제에서입니다.

---

*이 글은 원래 Velog에 2026-11-05에 올린 글입니다. 원문: [서버에서 빌드하다 다른 서비스가 멈췄다](https://velog.io/@du-log/build-in-ci-instead-of-server)*
