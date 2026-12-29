---
title: "느린 3D면 실패하라고 했는데 통과했어요, 인트로에서 렌더러 이름을 확인한 이유"
description: "첫 방문 인트로를 three.js로 바꾸면서 GPU 가속이 없으면 건너뛰게 하려고 했어요. 성능이 나쁘면 실패하라는 WebGL 옵션이 제 환경에서는 소프트웨어 렌더러를 그대로 통과시켰고, 결국 렌더러 이름을 확인했어요."
date: 2026-12-29
tags: ["three.js", "WebGL", "Next.js", "성능", "트러블슈팅"]
category: "트러블슈팅·회고"
series: "멀티 테넌트 구축기"
seriesOrder: 19
source: obsidian
---

첫 방문에만 나오는 인트로를 three.js 장면으로 다시 만들었어요. GPU 가속이 없는 환경에서는 장면을 건너뛰려고 WebGL 옵션을 하나 켰는데, 켜고 나서도 장면이 그대로 재생됐어요.

> 문제: 인트로가 나오는 동안 홈 화면은 잠겨요. 그런데 CPU로 3D를 그리는 환경에서도 장면이 끝까지 재생됐어요.
> 원인과 해결: `failIfMajorPerformanceCaveat` 옵션이 제 테스트 환경에서는 소프트웨어 렌더러를 거르지 못했어요. 렌더러 이름을 직접 확인하게 바꿨어요.
> 결과: 헤드리스 Chromium에서 다섯 번씩 쟀을 때 화면이 잠긴 시간의 중앙값이 6.1초에서 1.8초가 됐어요.

## 인트로가 끝나야 홈을 볼 수 있어요

인트로는 홈 화면을 덮고, 그동안 스크롤을 막아요. 그래서 장면이 멈추거나 파일을 못 받아도 잠금은 반드시 풀려야 했어요.

이 부분은 프레임이 아니라 타이머에 맡겼어요. 아래는 단순화한 코드예요.

```ts
// 장면을 준비하는 동안의 제한 시간
let endTimer = setTimeout(finish, 2500);

import("./introScene")
  .then(async ({ createIntroScene }) => {
    const scene = await createIntroScene(canvas);
    clearTimeout(endTimer);
    endTimer = setTimeout(finish, 4100); // 장면 길이
    scene.play();
  })
  .catch(finish);
```

마지막 프레임까지 그려지기를 기다리지 않는 구조예요. WebGL을 끈 경우, 3D 파일을 차단한 경우, 파일이 끝내 오지 않는 경우에 모두 잠금이 풀리는 것도 브라우저 테스트로 확인했어요.

남은 문제는 소프트웨어 렌더링이었어요. 제 개발 환경의 헤드리스 Chromium에는 GPU가 연결되어 있지 않아서 CPU가 3D를 대신 그려요. CPU로 3D를 그리면 화면이 잠긴 동안 메인 스레드까지 막힐 수 있어서, 이런 환경에서는 장면을 건너뛰기로 했어요.

## 옵션은 켜졌는데 컨텍스트가 만들어졌어요

WebGL에는 이 용도로 보이는 옵션이 있어요. `failIfMajorPerformanceCaveat`를 켜면 성능이 크게 떨어지는 환경에서 컨텍스트 생성이 실패해요. 실패하면 위 코드의 `catch`가 인트로를 끝내 주니 한 줄이면 될 것 같았어요.

그런데 옵션을 넣고 다시 돌려도 장면이 재생됐어요. 아래는 글을 쓰면서 옵션을 켠 채로 컨텍스트를 만들고 렌더러 이름을 출력해 본 결과예요. Chromium 159 헤드리스를 WSL에서 실행했어요.

| 실행 옵션 | 옵션을 켠 결과 | 렌더러 |
|---|---|---|
| 기본값 | 생성됨 | SwiftShader |
| `--use-angle=swiftshader` | 생성됨 | SwiftShader |
| `--use-angle=gl` | 생성됨 | llvmpipe |

SwiftShader와 llvmpipe는 둘 다 CPU로 그리는 소프트웨어 렌더러예요. 세 경우 모두 옵션이 걸러 주지 않았어요. 무엇을 "큰 성능 저하"로 볼지는 브라우저가 정해요. 이 브라우저가 왜 통과시켰는지까지는 확인하지 못했어요.

## 이름을 보고 직접 거절했어요

옵션은 그대로 두고, 만들어진 컨텍스트의 렌더러 이름을 한 번 더 확인하게 했어요. 역시 단순화한 코드예요.

```diff
  const renderer = new WebGLRenderer({
    canvas,
    failIfMajorPerformanceCaveat: true,
  });
+ if (isSoftwareRendered(renderer)) {
+   renderer.dispose();
+   throw new Error("Intro needs hardware-accelerated WebGL");
+ }
```

```ts
function isSoftwareRendered(renderer: WebGLRenderer) {
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|basic render/i.test(String(name));
}
```

예외를 던지면 이미 있던 `catch`가 받아요. 건너뛰는 길을 새로 만들지 않아도 됐어요.

대신 이름 목록에 기대는 방법이라는 약점이 생겼어요. 목록에 없는 렌더러이거나 브라우저가 이름을 가리면 장면이 그대로 재생돼요. 그때도 타이머가 있어서 잠금은 풀려요.

## 처음 적어 둔 숫자는 다시 나오지 않았어요

작업하던 날에는 "17.8초 잠기던 화면이 1.6초로 줄었다"고 기록했어요. 각각 한 번씩 잰 값이었어요. 글을 쓰면서 배포된 화면에서 다시 쟀더니 17.8초는 한 번도 나오지 않았어요.

이번에는 장면이 재생되는 경우와 건너뛰는 경우를 번갈아 다섯 번씩 쟀어요. 재생되는 쪽은 테스트에서 렌더러 이름을 가려 확인을 통과시켰어요.

| 화면이 잠긴 시간 | 중앙값 | 범위 |
|---|---|---|
| 장면이 재생됨 | 6.1초 | 5.4~8.7초 |
| 이름을 보고 건너뜀 | 1.8초 | 1.1~3.5초 |

SwiftShader를 쓰는 헤드리스 Chromium, 4코어 PC에서 다른 작업이 함께 돌던 상태로 잰 값이에요.

기록에는 "메인 스레드가 막혀서 잠겼다"는 설명도 있었어요. 다시 재 보니 4,100ms 타이머는 4,100~4,105ms에 울렸어요. 이번 측정에서 종료 타이머는 밀리지 않았고, 차이의 대부분은 4.1초짜리 장면을 틀지 않은 데서 나왔어요. 렌더링이 빨라진 게 아니라 볼 필요가 없는 장면을 뺀 결과예요.

건너뛰어도 1초 넘게 잠기는 이유는 확인하는 시점에 있어요. 화면은 첫 HTML의 스크립트가 바로 잠그는데, 렌더러 이름은 3D 코드와 이미지 일곱 장을 다 받은 뒤에야 확인해요. 건너뛸 방문자도 그 파일을 받는 셈이에요. 다섯 번 중 한 번은 이 준비가 2.5초를 넘겨 제한 시간 타이머가 인트로를 끝냈어요. 확인을 내려받기 앞으로 옮기는 일은 아직 하지 않았어요.

GPU가 있는 PC와 휴대폰에서 장면이 얼마나 부드러운지, GPU 가속이 꺼진 실제 PC에서도 같은 이름이 나오는지는 아직 확인하지 못했어요.
