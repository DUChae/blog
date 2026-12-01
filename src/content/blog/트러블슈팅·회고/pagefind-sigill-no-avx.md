---
title: "검색을 붙이려고 Pagefind를 깔았더니, 아무 말 없이 exit 1만 나왔어요"
description: "블로그에 Pagefind 검색을 붙이다가 최신 1.6.0이 제 PC에서 메시지 없이 exit 1로 끝났어요. 실제로는 바이너리가 SIGILL로 죽고 있었고, npm 래퍼가 그 신호를 exit 1로 바꿔 숨기고 있었어요. 원인을 좁힌 과정과 1.5.2로 고정한 이유를 정리했어요."
date: 2026-12-01
tags: ["Pagefind", "Astro", "트러블슈팅", "검색"]
category: "트러블슈팅·회고"
series: "블로그 만들기"
seriesOrder: 3
source: obsidian
---

블로그 글이 146편이 되도록 검색이 없었어요. 정적 사이트라 서버 없이 도는 Pagefind를 고르고 `npm install -D pagefind@1.6.0`으로 설치했는데, 설치 확인으로 `pagefind --version`을 쳤더니 아무것도 출력되지 않았어요. 종료 코드는 1이었고 에러 메시지도 없었어요.

> **요약**
> 문제: Pagefind 1.6.0이 메시지 없이 exit 1로 끝났어요.
> 원인: 바이너리가 SIGILL(지원하지 않는 CPU 명령)로 죽었고, npm 래퍼가 신호를 exit 1로 바꿔서 이유가 보이지 않았어요.
> 결과: 같은 PC에서 실행되는 1.5.2로 버전을 고정했고, 검색 색인에는 글 본문 146편만 담았어요.

## 버전만 찍어도 조용히 실패했어요

증상은 단순했어요. 버전 확인조차 실패했으니 빌드에 넣기 전 단계에서 걸린 셈이에요.

```text
$ npx pagefind --version
$ echo $?
1
```

빌드 스크립트를 `astro build && pagefind --site dist`로 바꿀 생각이었는데, 이대로였다면 Astro 빌드가 끝난 뒤 이유 없이 실패했을 거예요. 1.6.0으로 실제 빌드를 돌려 보지는 않았어요. 버전 확인에서 먼저 막혔거든요.

## 래퍼를 건너뛰고 바이너리를 직접 실행해 보니

`pagefind` 명령은 Node로 된 얇은 래퍼예요. 운영체제에 맞는 패키지(`@pagefind/linux-x64`)에 든 실제 바이너리를 찾아 실행하고, 그 종료 코드를 돌려줘요. 그래서 바이너리를 직접 실행해 봤어요.

```text
$ node_modules/@pagefind/linux-x64/bin/pagefind_extended --version
Illegal instruction
$ echo $?
132
```

여기서 처음으로 진짜 이유가 보였어요. 132는 128에 신호 번호 4(SIGILL)를 더한 값이에요. CPU가 모르는 명령어를 만나 프로세스가 죽었다는 뜻이에요.

그럼 래퍼는 왜 아무 말이 없었을까요. 래퍼 코드를 열어 보니 마지막 줄에 답이 있었어요. 아래는 실제 코드에서 관련된 줄만 남긴 거예요.

```js
const processResult = spawnSync(binaryPath, args, { stdio: [process.stdin, process.stdout, process.stderr] });
process.exit(processResult.status ?? 1);
```

`spawnSync`는 자식 프로세스가 신호로 죽으면 `status`를 `null`로, `signal`을 `'SIGILL'`로 돌려줘요. 래퍼는 `status`만 보고 `null`이면 1로 끝나요. 신호 정보는 버려져요. `--verbose`를 붙이면 `Process exited with status null`까지는 보이지만, 그게 SIGILL이라는 말은 끝내 나오지 않아요.

```text
{ status: null, signal: 'SIGILL' }
```

위 결과는 같은 바이너리를 `spawnSync`로 실행하고 반환값을 그대로 찍은 거예요.

## CPU를 확인하고 이전 버전을 돌려 봤어요

SIGILL이면 바이너리가 이 CPU에 없는 명령어를 쓴다는 뜻이에요. 제 PC는 Intel Pentium Gold G6405이에요. `/proc/cpuinfo`의 플래그를 보니 SSE4.2와 POPCNT는 있지만 AVX, AVX2, BMI, FMA는 없었어요.

그다음 이전 버전 바이너리를 내려받아 같은 명령을 돌렸어요.

| 버전 | `pagefind_extended --version` | 종료 코드 |
| --- | --- | --- |
| 1.6.0 | Illegal instruction | 132 |
| 1.5.2 | pagefind 1.5.2 | 0 |
| 1.4.0 | pagefind 1.4.0 | 0 |

측정 환경은 WSL2 위 Linux, Pentium Gold G6405이에요. 1.6.0에서 정확히 어떤 명령어가 문제인지는 확인하지 못했어요. 바이너리를 디스어셈블하지 않았고 릴리스 노트에서도 근거를 찾지 않았어요. 제가 확인한 것은 "이 CPU에서 1.6.0은 SIGILL로 죽고, 1.5.2는 돈다"까지예요. AVX가 없는 것이 원인일 가능성이 높지만 확정은 아니에요.

## 1.5.2로 고정하고, 색인 범위를 좁혔어요

1.6.0을 그대로 두면 이 PC에서 `npm run build`가 깨져요. 그래서 1.5.2로 내렸어요. `^1.5.2`처럼 범위로 적으면 다음 설치 때 1.6.0이 다시 들어올 수 있어서 정확한 버전으로 고정했어요. 아래는 `package.json`에서 바뀐 줄만 남긴 거예요.

```diff
   "scripts": {
-    "build": "astro build",
+    "build": "astro build && pagefind --site dist",
   },
   "devDependencies": {
+    "pagefind": "1.5.2",
```

색인 범위는 처음부터 글 본문으로 한정했어요. 사이트 전체는 277페이지지만, 글 본문을 감싸는 요소에만 `data-pagefind-body`를 붙여서 색인에는 글 146편만 들어가요. 그래서 홈, 목록, 태그 페이지는 검색 결과에 나오지 않아요.

버전을 맞추고 검색을 돌려 보니 결과 제목이 이상했어요. 이 블로그는 한 페이지에 한국어 제목과 영어 제목을 함께 두고 언어 토글로 한쪽만 보여 줘요. 그런데 검색 결과에는 "음원 정산을 프로그램으로 옮기기까지From one person spending days in Excel..."처럼 `h1`에 든 두 제목이 붙어서 나왔어요. 원문 제목만 담은 숨긴 요소를 따로 두어 해결했어요.

```diff
 <h1><PostText post={post} /></h1>
+<span data-pagefind-meta="title" hidden>{title}</span>
```

## 확인한 것과 아직 모르는 것

로컬에서 `npm run build`를 돌리면 Astro 빌드 뒤에 Pagefind가 "Indexed 146 pages"를 출력해요. Playwright로 검색 페이지를 열어 `정산`과 `settlement`를 검색하니 둘 다 결과가 3건 나왔고, 제목에는 한국어 원문만 나왔어요. 영어 번역본도 본문 색인에 들어가서 영어 검색어로도 찾아져요.

얻은 것은 로컬과 배포 빌드가 같은 Pagefind 버전을 쓴다는 점이에요. 포기한 것은 1.6.0 이후의 개선이에요. 1.5.2에 머무는 동안은 새 버전의 기능과 수정을 받지 못해요. 버전을 올리려면 그 버전이 이 CPU에서 도는지 먼저 확인해야 해요.

Cloudflare Pages 빌드 서버에서 Pagefind가 잘 도는지는 이 글을 쓰는 시점에 아직 확인하지 못했어요. 이번에 이유를 찾은 건 래퍼를 건너뛰고 바이너리를 직접 실행했을 때였어요. npm 래퍼로 감싼 네이티브 도구가 메시지 없이 exit 1로 끝나면, 바이너리를 직접 돌려 보면 신호가 보일 수 있어요.
