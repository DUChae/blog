---
title: "Caddyfile에 블록을 넣었는데 Caddy는 몰랐어요: 공용 서버 배포에서 만난 bind mount 함정 두 개"
description: "다른 서비스들이 이미 도는 서버에 캡처 서비스를 올리다가 두 번 막혔어요. 설정 파일 자리에 폴더가 생겼고, 리버스 프록시는 고친 설정 파일을 끝까지 보지 못했어요. 둘 다 Docker가 파일 하나를 컨테이너에 연결하는 방식에서 나온 문제였어요."
date: 2026-12-02
tags: ["Docker", "Docker Compose", "Caddy", "Cloudflare", "배포"]
category: "백엔드"
series: "웹 캡처 서비스 구축기"
seriesOrder: 6
source: obsidian
---

리버스 프록시 설정 파일 끝에 새 사이트 블록을 붙이고, 설정 검사에서 `Valid configuration`을 받고, reload까지 했어요. 그런데 새 주소로 요청하면 Cloudflare가 525를 돌려줬어요. 프록시 로그에는 그 도메인이 한 줄도 없었어요.

> **요약**
> 문제: 설정 파일 자리에 root 소유 폴더가 생겼고, 프록시 컨테이너는 덧붙인 설정 블록을 보지 못했어요.
> 원인: 둘 다 파일 하나를 bind mount로 연결할 때 생기는 일이었어요. 없는 파일은 폴더로 만들어지고, 연결된 파일은 처음 연결한 그 파일로 고정돼요.
> 결과: 폴더를 지우고 파일을 먼저 만든 뒤 띄웠고, 프록시 컨테이너를 재시작하자 바깥 주소에서 결과 이미지가 `200 image/webp`로 받아졌어요.

## 공용 서버에 붙이는 구성

5편 끝에서 운영 서버가 정해지면 그 위에서 확인하는 게 다음 단계라고 했는데요. 정해진 서버는 이미 여러 서비스가 Docker Compose로 도는 VPS였어요. 80과 443은 프록시 컨테이너(여기서는 `edge-proxy`라고 부를게요) 하나가 받고, 사이트마다 블록을 두고 인증서를 자동으로 받는 구조였어요. 도메인은 앞에 Cloudflare 프록시를 거쳐요.

그래서 캡처 서비스 쪽은 compose 파일을 바꾸지 않고 서버 전용 override 파일 하나만 더했어요. API 컨테이너를 프록시가 있는 Docker 네트워크에 별칭으로 붙이는 내용이에요.

```yaml
# compose.override.yml (이 서버 전용, 단순화)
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

호스트의 `127.0.0.1:8080`은 이미 다른 서비스가 쓰고 있어서, 서버 안에서 확인할 때 쓰는 포트는 `18080`으로 옮겼어요. 바깥 요청은 프록시가 네트워크 별칭으로 바로 넘겨요.

```mermaid
flowchart LR
  C[호출하는 서버] --> CF[Cloudflare]
  CF --> P[edge-proxy 컨테이너]
  P -->|web 네트워크, capture-api:8080| A[API 컨테이너]
  A --> W[워커와 큐 DB]
```

## 첫 번째: 설정 파일 자리에 폴더가 있었어요

서버에서 예시 설정을 복사하는데 이런 오류가 났어요.

```text
cp: cannot create regular file 'config.json/config.example.json': Permission denied
```

`config.json`이 파일이 아니라 폴더라는 뜻이에요. 이 서비스의 compose는 설정 파일을 컨테이너에 읽기 전용으로 연결해요.

```yaml
volumes:
  - ${CONFIG_FILE:-./config.json}:/run/config/config.json:ro
```

compose의 짧은 볼륨 문법은 연결할 호스트 경로가 없으면 그 자리에 폴더를 만들어요. 설정 파일을 만들기 전에 `docker compose up`이 한 번 돈 것으로 보여요. Docker 데몬이 만든 폴더라 일반 계정으로는 그 안에 쓸 수 없었던 거예요. 폴더의 소유자를 직접 찍어 보지는 못했어요.

이 서버는 sudo를 되도록 쓰지 않는 정책이었어요. 그래서 컨테이너를 내린 뒤 같은 폴더를 연결한 일회용 컨테이너로 지웠어요.

```sh
docker compose down
docker run --rm -v "$PWD:/d" alpine rmdir /d/config.json
```

파일을 먼저 만들고 다시 띄우자, 예시 글자를 key 자리에 그대로 넣은 요청에 API가 401을 돌려줬어요. 설정을 읽고 key 검사까지 한다는 뜻이에요.

## 두 번째: 덧붙인 블록을 프록시가 못 봤어요

서버 안에서는 캡처가 끝까지 돌았어요. 결과 파일도 `127.0.0.1:18080`에서 `200 image/webp`로 받아졌어요. 남은 건 프록시에 사이트 블록을 붙이는 일이었어요. 프록시 설정은 호스트의 Caddyfile 하나를 컨테이너에 연결해 쓰고 있어서, 편집기 대신 덧붙이기로 넣었어요.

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

검사는 통과했고 reload도 오류가 없었어요. 하지만 바깥 요청은 525였어요. Cloudflare가 원 서버와 TLS 연결을 맺지 못했다는 코드예요. 프록시가 새 도메인의 인증서를 받는 중인가 싶어 로그에서 도메인을 찾았지만 아무것도 없었어요.

그래서 컨테이너 안에서 파일을 직접 봤어요.

```sh
docker exec edge-proxy grep -n 'capture' /etc/caddy/Caddyfile   # 결과 없음
```

호스트 파일에는 있는 블록이 컨테이너 안 같은 경로에는 없었어요. 앞의 `validate`가 통과한 것도 그래서예요. 컨테이너가 보는 예전 파일을 검사했던 거예요.

## 원인: 파일 bind mount는 처음 연결한 파일을 계속 봐요

파일 하나를 bind mount하면 컨테이너는 경로가 아니라 그때 연결된 파일 자체를 봐요. 편집기 중에는 저장할 때 새 파일을 쓰고 이름을 바꿔 원래 파일을 대체하는 것이 있어요. `sed -i`도 같은 방식이에요. 이렇게 바뀌면 호스트에서는 같은 경로가 새 파일을 가리키지만, 컨테이너는 계속 옛 파일을 봐요.

이번에 덧붙인 `>>`는 파일을 바꿔치지 않고 그 파일 끝에 써요. 그런데도 블록이 안 보였으니, 그 전에 누군가 이 Caddyfile을 대체하는 방식으로 저장한 적이 있었다고 보는 게 맞아요. inode를 직접 비교하지는 않았으니, 이 부분은 관찰에 맞춘 설명이에요.

## 해결: 컨테이너를 재시작하고, 먼저 컨테이너 안을 봐요

컨테이너를 재시작하면 bind mount를 다시 연결해요.

```sh
docker restart edge-proxy
docker exec edge-proxy grep -n 'capture' /etc/caddy/Caddyfile   # 72:capture.example.com {
```

이번엔 블록이 보였고, 잠시 뒤 바깥 주소에서 결과 파일이 받아졌어요.

| 확인 | 재시작 전 | 재시작 후 |
| --- | --- | --- |
| 컨테이너 안 Caddyfile에서 블록 검색 | 결과 없음 | 72번째 줄에 있음 |
| 바깥 HTTPS로 결과 파일 요청 | 525 | `200 image/webp` |

측정은 서버에서 `curl -w '%{http_code} %{content_type}'`로 했어요.

재시작에는 대가가 있었어요. 프록시는 다른 사이트들도 받고 있어서 잠깐 함께 끊겨요. 또 컨테이너가 옛 파일을 보고 있었다면, 호스트 파일에 반영되지 않은 다른 수정이 있었을 수도 있어요. 재시작이 그 수정까지 한꺼번에 적용해요. 그래서 재시작 직후 다른 사이트들을 하나씩 요청해 봤고, 모두 502나 525 없이 서비스 쪽 응답(200, 302, 404)을 받았어요.

## 결과와 남은 것

배포 문서에는 두 가지를 순서로 넣었어요. 설정 파일을 만든 뒤에 compose를 띄운다. 프록시를 reload하기 전에 `docker exec`로 컨테이너 안 파일에 블록이 보이는지 먼저 확인하고, 안 보이면 재시작한다.

5편에서 남겨 둔 프록시 제한 시간도 이번에 확인했어요. 이 프록시는 응답 제한 시간을 따로 두지 않았고, 앞단 Cloudflare는 약 100초까지 기다려요. 90초 대기는 그 안에 들어가지만 여유는 10초예요.

근본적으로는 파일 대신 폴더를 연결하면 편집기 저장 방식과 상관없이 새 내용이 보여요. 다만 이 프록시는 다른 서비스들도 함께 쓰는 설정이라 이번에는 바꾸지 않았어요.
