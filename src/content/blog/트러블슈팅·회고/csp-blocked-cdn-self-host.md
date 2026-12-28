---
title: "운영 페이지에서 아이콘이 사라졌는데, 원인은 저장소에 없는 CSP 헤더였어요"
description: "오랜만에 연 운영 페이지에서 아이콘이 사라지고 글꼴이 바뀌어 있었어요. 저장소에는 없는 CSP 헤더가 운영 응답에 붙어 CDN을 막고 있었어요. 라이브러리 네 개를 서버 안으로 옮기고, 운영 정책을 로컬 응답에 씌워 16개 화면을 확인했어요."
date: 2026-12-28
tags: ["CSP", "CDN", "PHP", "Playwright", "트러블슈팅"]
category: "트러블슈팅·회고"
series: "공공 웹사이트 구축기"
seriesOrder: 12
source: obsidian
---

오랜만에 운영 페이지를 열었는데 카드마다 있던 아이콘이 없었어요. 글자 모양도 어딘가 달라 보였어요. 무엇이 바뀐 건지 화면만 봐서는 알 수가 없었어요.

> **문제.** 운영 페이지에서 아이콘이 사라지고 글꼴이 기본 글꼴로 바뀌었어요.
> **원인.** 저장소에 없는 CSP 헤더가 운영 응답에 붙어 있었고, 허용 목록에 우리가 쓰던 CDN 두 곳이 없었어요.
> **해결.** 라이브러리 네 개를 서버 안으로 옮겼어요. 운영 정책을 로컬 응답에 씌운 헤드리스 Chromium으로 16개 화면을 봤고 CDN 차단은 0건이었어요.

## 콘솔에 쌓여 있던 차단 메시지

브라우저 콘솔을 여니 빨간 줄이 쌓여 있었어요. 줄여서 옮기면 이런 내용이에요.

```text
Loading the stylesheet 'https://cdn.jsdelivr.net/.../bootstrap-icons.min.css'
violates the following Content Security Policy directive: "style-src ..."
The action has been blocked.
```

CSP(Content Security Policy)는 "이 페이지는 이 주소의 자원만 불러와도 된다"고 서버가 브라우저에 알려 주는 응답 헤더예요. 목록에 없는 주소의 스타일이나 글꼴은 브라우저가 요청 단계에서 막아요.

같은 메시지가 두 번씩 나오는 것도 눈에 띄었어요. 하나에는 `report-only`라고 적혀 있고, 다른 하나에는 `The action has been blocked`라고 적혀 있었어요. 기록만 하는 정책과 실제로 막는 정책이 함께 걸려 있었던 거예요.

## 저장소를 아무리 뒤져도 없는 설정

먼저 저장소에서 CSP 설정을 찾았는데 한 줄도 없었어요. 그래서 운영 응답의 헤더를 직접 읽었고, 거기에 정책이 있었어요. 웹 서버나 그 앞의 프록시가 붙이는 것으로 추정해요. 언제부터 붙었는지는 확인하지 못했어요.

막힌 것과 화면 변화를 맞춰 보니 증상이 설명됐어요.

| 자원 | 불러오던 곳 | 운영 화면에서 생긴 일 |
| --- | --- | --- |
| Bootstrap Icons | jsDelivr | 아이콘이 사라짐 |
| Pretendard 글꼴 | jsDelivr | 기본 글꼴로 표시됨 |
| AOS, Swiper | unpkg, jsDelivr | 스크롤 효과와 슬라이더 파일이 정책에 걸림 |

로컬에서 개발할 때는 이 문제를 만날 수가 없었어요. PHP 내장 서버는 이 헤더를 붙이지 않으니까요.

## 허용을 부탁할지, 안으로 들여올지

선택지는 두 개였어요.

| 선택지 | 좋은 점 | 걸리는 점 |
| --- | --- | --- |
| 서버 관리자에게 CDN 허용 요청 | 코드를 안 고쳐도 됨 | 반영될 때까지 화면이 깨져 있고, 정책이 바뀌면 다시 깨질 수 있음 |
| 파일을 서버 안에 둠 | 우리가 바로 고칠 수 있고 정책의 `'self'`에 들어감 | 버전 업데이트를 직접 해야 하고 저장소가 커짐 |

파일을 안으로 들여오는 쪽을 골랐어요. 버전은 쓰던 것으로 고정하고 폴더 이름에 적었어요. `@11`처럼 큰 버전만 적어 두었던 Swiper는 11.2.10으로 고정했어요. 아래는 단순화한 코드예요.

```diff
-<link rel="stylesheet"
-  href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">
-<link rel="stylesheet" href="https://unpkg.com/aos@2.3.4/dist/aos.css">
+<link rel="stylesheet"
+  href="<?= assetUrl('/inc/vendor/bootstrap-icons-1.11.3/bootstrap-icons.min.css') ?>">
+<link rel="stylesheet" href="<?= assetUrl('/inc/vendor/aos-2.3.4/aos.css') ?>">
```

스타일시트 링크만 바꾸면 끝이 아니었어요. 글꼴은 공통 CSS의 `@font-face`와 `<head>`의 `preload` 양쪽에 CDN 주소가 있었어요. 슬라이더를 쓰는 페이지들도 각자 주소를 적어 두고 있었어요. Google Fonts는 정책이 허용하고 있어서 그대로 뒀어요.

## 운영 정책을 로컬에 씌워서 확인했어요

정책이 운영에만 있으니, 로컬에서 화면이 잘 나오는 건 증거가 안 돼요. 그래서 운영 헤더를 읽어 와 로컬 문서 응답에 붙이고 헤드리스 Chromium으로 열었어요. Playwright로 쓰면 이런 모양이에요(단순화했어요).

```js
await page.route(localUrl, async (route) => {
  const res = await route.fetch();
  await route.fulfill({
    response: res,
    headers: { ...res.headers(), 'content-security-policy': productionCsp },
  });
});
page.on('console', (m) => {
  if (m.text().includes('Content Security')) console.log(m.text());
});
```

아래 그림에서 볼 것은 정책만 운영 것이고 코드는 로컬 것이라는 점이에요.

```mermaid
flowchart LR
    A[운영 응답] -->|CSP 헤더만 읽음| C[테스트 스크립트]
    B[로컬 서버의 고친 코드] --> C
    C --> D[헤드리스 Chromium]
    D --> E[차단 메시지 확인]
```

공개 화면 16개를 이렇게 열었고 CDN 차단은 0건이었어요. 배포한 뒤에는 처음 문제가 보였던 운영 페이지의 HTML에 CDN 주소가 남아 있지 않고, 옮긴 파일들이 모두 200으로 응답하는 것을 확인했어요.

이 방법은 덤도 있었어요. 같은 정책이 장소 안내의 지도 iframe도 막는다는 걸 이때 알았어요. 유튜브 썸네일은 정책 문구로 볼 때 막히는 것으로 판단했어요. 이 둘은 우리 파일로 바꿀 수 있는 자원이 아니라서, 서버 관리자에게 보낼 허용 요청으로 정리했고 아직 남아 있어요.

대신 떠안은 것도 있어요. 글꼴만 6.7MB가 저장소에 들어왔고, 라이브러리 보안 업데이트를 이제 직접 챙겨야 해요. 그리고 작업 기록에 규칙을 하나 적어 뒀어요. 새 외부 자원은 CDN으로 추가하지 않는다는 것이에요. 로컬에서는 잘 되고 운영에서만 깨지니까요.
