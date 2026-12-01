---
title: "Shorts 사용 내역에는 Custom ID가 없어요, 자산 보고서를 붙여서 채운 방법"
description: "YouTube Shorts 사용 내역에는 곡을 구분할 Custom ID 열이 없어요. 월말 자산 보고서를 Asset ID로 붙이고, 그래도 비는 자산만 Content ID API로 조회해서 9월 Shorts 자산 5,089개의 공란을 0개로 만든 과정을 정리했어요."
date: 2026-11-30
tags: ["YouTube Reporting API", "TypeScript", "데이터 결합", "정산"]
category: "백엔드"
series: "음원 정산 자동화 구축기"
seriesOrder: 2
source: obsidian
---

음원 유통사의 월 정산 파일을 YouTube Reporting API로 만드는 일을 하고 있어요. 광고와 구독 수익 파일은 곡마다 Custom ID가 붙어 나와서 바로 쓸 수 있었는데요. Shorts 사용 내역을 만들려고 원본 보고서를 열어 보니 Custom ID 열이 아예 없었어요.

> **요약**
> 문제: Shorts 사용량이 들어 있는 보고서에는 Asset ID만 있고, 유통사가 곡을 구분하는 Custom ID가 없어요.
> 해결: 같은 달의 자산 보고서를 Asset ID로 붙이고, 거기서도 비는 자산만 Content ID API로 조회해요.
> 결과: 2026년 9월 Shorts 자산 5,089개 중 5,088개는 자산 보고서로, 1개는 API로 채워져 공란이 0개였어요(로컬 9월 데이터로 직접 집계).

## Shorts 사용량은 어디에 있고 무엇이 빠져 있나

Shorts 사용량은 일별 `content_owner_asset_combined_a3` 보고서에 있어요. 재생 위치(`playback_location_type`)가 `10`인 행이 Shorts예요. 이 보고서의 열은 다음과 같아요.

```text
date,channel_id,video_id,asset_id,claimed_status,uploader_type,...,
country_code,playback_location_type,...,views,engaged_views,watch_time_minutes,...
```

`asset_id`, `video_id`, `engaged_views`는 있지만 `custom_id`는 없어요. 유통사는 Shorts 수익을 곡별 Engaged Views 점유율로 나눠서 정산하기 때문에, 곡을 알아볼 Custom ID가 빠지면 분배 파일을 넘길 수가 없어요.

Asset ID는 YouTube가 붙이는 번호이고, Custom ID는 유통사가 자기 곡 관리 번호로 등록한 값이에요. 정산을 받는 쪽은 Custom ID로 자기 장부와 맞춰 봐요.

## 고를 수 있었던 방법

방법은 세 가지가 있었어요.

| 방법 | 장점 | 걸리는 점 |
| --- | --- | --- |
| 담당자가 Custom ID를 직접 입력 | 코드가 필요 없음 | 9월 기준 자산이 5천 개가 넘음 |
| 자산마다 Content ID API 조회 | 그 시점의 최신 값 | 한 번에 50개씩 요청, 추가 OAuth 권한 필요 |
| 월별 자산 보고서(`content_owner_asset_a3`)를 Asset ID로 결합 | 이미 내려받는 파일이라 추가 호출이 없음 | 보고서가 만들어진 시점의 값 |

자산 보고서에는 유통사가 등록한 자산의 `asset_id`, `custom_id`, 제목, ISRC가 들어 있어요. 정산 패키지를 만들 때 이미 이 파일을 내려받고 있었어요.

## 결합을 기본으로, API는 남은 자산에만

지금 구조는 자산 보고서를 먼저 쓰고, 거기에 Custom ID가 없는 자산만 Content ID API 결과로 채워요. 아래는 실제 코드를 줄인 거예요.

```ts
// a3 스냅샷에 Custom ID가 없는 자산만 같은 달 Content ID API 조회 결과로 채운다.
for (const assetId of lookedUpAssetIds) {
  const existing = this.metadataMap.get(assetId) ?? normalizeMetadata({ assetId });
  if (existing.customId) continue; // 자산 보고서 값이 있으면 그대로 둔다
  const customId = contentIdCustomIds.get(assetId);
  if (!customId) continue;
  this.metadataMap.set(assetId, { ...existing, customId });
}
```

API 조회 대상도 처음부터 좁혀요. 조회 스크립트는 Shorts 행(`playback_location_type === "10"`)과 수익 보고서에 나온 자산 중에서 자산 보고서로 Custom ID를 정하지 못한 것만 모아요. 50개씩 묶어 요청하고, 묶음이 400이나 404로 거절되면 자산별로 다시 물어서 원인이 된 자산만 `not_found`로 남겨요.

흐름을 그리면 이래요.

```mermaid
flowchart LR
  A[일별 combined 보고서<br/>playback_location_type=10] --> B[Asset ID x 국가 x 영상 집계]
  C[월별 자산 보고서] --> D{Custom ID 있음?}
  B --> D
  D -- 예 --> E[Shorts 사용 내역]
  D -- 아니오 --> F[Content ID API 조회 결과]
  F --> E
```

일부러 비워 두는 경우도 있어요. 곡 하나에 지분 Custom ID가 여러 개 등록돼 있으면 어느 값이 맞는지 메타데이터만으로는 정할 수 없어요. 이런 곡은 Custom ID를 비우고 사람이 확인하는 목록으로 보내요. 10월 운영 로그에서는 284곡이 이렇게 비워졌어요.

## 결합하다가 생긴 오분류

결합 과정에서 실제 버그가 하나 나왔어요. 9월 Shorts 파일의 Category 열에 `Publishing`이 1,368개 자산에 찍혀 있었는데, 확인해 보니 모두 일반 CMS의 음원(Sound Recording)이었어요(당시 작업 기록 기준).

원인은 우리 코드였어요. 저작권 쪽 자산 보고서에는 곡이 들어간 음원이 `sr_asset_id`로 함께 나와요. 이 행을 읽을 때 이미 인접권으로 분류된 자산을 `Publishing`으로 덮어쓰고 있었어요.

```diff
  private recordAsset(assetId, row, category, profile) {
+   // 저작권 CMS 메타데이터의 음원(sr_asset_id)은 곡이 들어간 일반 CMS 음원이므로 이미 확인된 분류를 덮지 않는다.
+   const existingCategory = this.metadataMap.get(assetId)?.sourceCategory;
+   if (profile === "publishingRecording" && existingCategory) category = existingCategory;
```

고친 뒤 9월 Shorts 파일을 다시 만들어 보니 1,368곡이 모두 `Neighboring`으로 바뀌었어요. 다른 정산 파일 다섯 개는 바이트 단위로 같았어요(이것도 당시 작업 기록 기준). Shorts 분배는 Category와 관계없이 전체 행의 Engaged Views로 나누도록 계산을 따로 정해 두었어요.

## 얻은 것과 포기한 것

로컬에 있는 9월 데이터로 다시 집계해 봤어요.

| 항목 | 값 |
| --- | --- |
| Shorts 자산 수 | 5,089 |
| 자산 보고서로 Custom ID 확보 | 5,088 |
| 자산 보고서에 없어 API로 확보 | 1 |
| 결합 후 Custom ID 공란 | 0 |

측정: 2026년 9월 `shorts_video_usage_detail` 원본(134,446행)의 Asset ID를 9월 자산 보고서와 Content ID 조회 결과 파일에 대조했어요.

포기한 것도 있어요. 정산에 쓰는 자산 보고서는 그 달 말일의 스냅샷이라, 그 뒤에 CMS에서 바꾼 Custom ID는 그 달 정산에 반영되지 않아요. Content ID API를 쓰려고 OAuth에 `youtubepartner` 권한을 추가했어요. 저장된 토큰에 이 권한이 없으면 프로그램이 다시 로그인을 요청해요.

그리고 결합으로는 없는 값을 만들 수 없어요. 자산 보고서와 API 양쪽에서 Custom ID가 비어 있으면 CMS에 아예 등록되지 않은 거예요. 그런 자산은 정산 4단계에서 사람이 입력하도록 목록으로 넘기고, 공란이 남아 있으면 5단계 정산금 계산이 실행되지 않게 했어요.

나중에 YouTube 쪽에서 이 문제에 대한 답변을 받았는데요. Shorts 내역의 Asset ID를 기준으로 자산 보고서를 결합하라는 내용이었어요. 이미 쓰고 있던 방식과 같아서 따로 바꾼 것은 없어요.

다음 편에서는 이렇게 모은 행으로 정산금을 계산할 때 JavaScript `number` 대신 BigInt 십진수를 쓴 이유를 다뤄요.
