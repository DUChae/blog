---
title: "무제한 요금제에서 '비용'은 얼마인가요: 가치와 결제액을 나눈 이유"
description: "사용 이벤트의 금액을 그대로 합산했더니 이번 달 총액이 실제 결제액보다 부풀었어요. Cursor의 totalCents와 chargedCents를 나눠 쓰는 코드, ChatGPT의 웹과 코드 CLI를 분리하는 필드 판독, 그리고 '지출'을 문장으로 정의한 뒤 지표를 다시 세운 과정이에요."
date: 2026-05-27
tags: ["Cursor", "ChatGPT", "지표설계", "비용", "대시보드"]
category: "백엔드"
series: "AI 사용량 통합 대시보드 구축기"
seriesOrder: 3
source: obsidian
---

데이터를 다 모으고 나서 가장 오래 고민한 것은 집계 코드가 아니라 단어였어요. 이 화면의 "비용"은 무엇을 뜻하는가.

처음에는 간단했어요. 각 서비스의 사용 이벤트에 금액이 있고, 그걸 더하면 이번 달 비용이에요. 그렇게 만들었더니 Cursor 월 비용이 카드 청구서와 맞지 않았어요. 숫자는 화면에서 틀린 티가 나지 않아서, 청구서를 따로 보지 않으면 알 수 없는 종류의 오류였어요.

> **요약**
> 문제: 무제한 요금제에서 사용 이벤트의 금액은 결제액이 아니라 사용 가치예요.
> 결정: `included`(구독 혜택 공제), `onDemand`(실제 추가 결제), `subscription`(고정 구독료)을 분리하고, 요약은 "고정 구독료 + 추가 결제액"으로 계산해요.
> 결과: 화면의 세 지표와 요약 합계가 같은 정의를 쓰게 됐어요.

## 무제한 요금제의 금액은 무엇인가

Cursor Pro는 정액이에요. 한 달에 정해진 금액을 내면 정해진 한도까지 써요. 그런데 사용 이벤트마다 금액이 두 가지로 붙어 있어요. 하나는 그 요청이 정상 요금이었다면 얼마였는지를 나타내는 **가치**이고, 다른 하나는 그때 실제로 청구된 금액이에요. 무제한 구간 안에서는 가치가 쌓여도 청구는 0이에요.

이걸 구분하지 않고 가치를 그대로 더하면 이렇게 돼요.

| 더한 값 | 표시되는 것 | 사실 |
| --- | --- | --- |
| 이벤트 가치 합계 | 사용 가치 합계 | 이번 달에 실제로 낼 돈이 아님 |
| 구독료 | 고정 지출 | 한도 안에서 얼마를 쓰든 같음 |
| 추가 결제액 | 초과분 | 가치와 무관하게 청구된 금액 |

세 가지가 섞이면 요약 숫자가 부풀어요. 사용을 많이 한 달에는 "이번 달 지출"이 청구서의 몇 배가 되고, 적게 쓴 달에는 구독료보다 작아져요. 둘 다 사실이 아니에요.

## 셋으로 나눴어요

그래서 하나의 비용 값을 세 필드로 나눴어요.

| 필드 | 의미 | 어디에 쓰나 |
| --- | --- | --- |
| `included` | 구독 혜택으로 공제된 가치 | 상세 화면의 "구독 혜택 공제액" |
| `onDemand` | 한도를 넘어 실제로 청구된 금액 | 요약의 추가 결제액 |
| `subscription` | 계정당 고정 구독료 | 요약의 고정 구독료 명세 |

요약의 "이번 달 총 지출 예정"은 `subscription + onDemand`예요. 사용 가치는 여기에 들어가지 않아요. 대신 서비스 상세 화면에서 세 지표를 나란히 보여 줘요.

이벤트를 읽는 코드는 짧지만, 어느 필드를 쓰느냐가 전부예요.

```typescript
for (const event of filteredRaw.usageEventsDisplay ?? []) {
  const usage = event.tokenUsage ?? {};
  const valueCents = numberValue(usage.totalCents);     // 정상 요금 기준 가치
  const chargedCents = numberValue(event.chargedCents); // 실제 청구액 (무제한 구간은 0)

  totals.cost.included += valueCents - chargedCents;     // 구독이 덮어 준 부분
  totals.cost.onDemand += chargedCents;                  // 정말 나간 돈
}
totals.cost.subscription = monthlyPrice * accountCount; // 계정마다 붙어요
```

`included`를 `value - charged`로 계산한 이유는 서비스가 "공제액"을 따로 주지 않기 때문이에요. 두 값이 모두 이벤트에 있어서 차이로 구할 수 있었어요. 차이가 음수로 나오는 이상한 이벤트가 있으면 0으로 자르지 않고 그대로 두고 로그를 남겼어요. 음수가 나온다는 것은 필드 해석이 틀렸다는 신호니까요.

일별 비용 그래프에서는 Cursor의 비용을 0으로 둬요. 일별로 "이날 쓴 가치"를 비용처럼 그리면, 매일 결제가 일어난 것처럼 보여요. 소비량은 토큰 탭에서 보게 했어요.

## 계정이 여러 개일 때

계정마다 구독료가 붙어요. 계정 세 개를 쓰면 구독료도 세 번 나가요. 그래서 구독료 명세 카드에는 서비스별 금액과 Cursor 계정 수를 함께 보여 줘요.

계정 선택을 바꾸면 모든 숫자가 그 계정 기준으로 다시 계산돼요. 계정→모델 2단 선택으로 좁혀 들어갈 수 있어요. 이때도 합계의 정의는 같아요. 계정을 하나 고르면 그 계정의 `subscription + onDemand`가 나와요.

## ChatGPT는 웹과 CLI를 나눠야 했어요

ChatGPT 사용량에는 웹 대화와 코드 CLI 사용이 섞여 있어요. 이 둘을 합치면 "사람이 대화를 몇 번 했는가"와 "에이전트가 코드를 얼마나 생성했는가"가 구분되지 않아요.

일별 응답에는 사용 주체를 구분하는 필드가 있었어요. `CODEX_CLI`로 표시된 클라이언트의 사용량을 따로 더하고, 전체에서 빼면 웹 사용이 남아요.

```typescript
const clients = getArray(bucket.clients).map(getObject);
const cli = clients
  .filter((client) => String(client.client_id ?? '') === 'CODEX_CLI')
  .reduce(addUsage, { inputTokens: 0, outputTokens: 0, requests: 0 });

const total = readUsage(bucket.totals ?? bucket);
const web = {
  inputTokens: Math.max(total.inputTokens - cli.inputTokens, 0),
  outputTokens: Math.max(total.outputTokens - cli.outputTokens, 0),
  requests: Math.max(total.requests - cli.requests, 0),
};
```

문제는 응답 필드 이름이 한 가지가 아니라는 것이었어요. 같은 값을 `uncached_text_input_tokens`와 `uncachedTextInputTokens`처럼 두 이름으로 주거나, `turns`와 `requests`를 섞어 써요.

```typescript
function readUsage(value: Record<string, unknown>) {
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    inputTokens:
      num(value.uncached_text_input_tokens ?? value.uncachedTextInputTokens) +
      num(value.cached_text_input_tokens ?? value.cachedTextInputTokens),
    outputTokens: num(value.text_output_tokens ?? value.textOutputTokens ?? value.output_tokens),
    requests: num(value.turns ?? value.requests ?? value.request_count),
  };
}
```

여러 후보 이름을 순서대로 확인하고, 있는 값을 쓰게 했어요. 하나도 없으면 0이 아니라 스키마 오류로 처리해요. 필드가 사라진 것을 0으로 해석하면, 그 순간부터 조용히 틀린 숫자가 쌓여요.

빼기에서도 0으로 자르는 `Math.max`를 썼어요. CLI 값이 전체보다 큰 순간이 있으면 그건 API 응답이 어긋난 것이고, 음수 사용량을 화면에 보여 주는 것보다 0으로 두고 원인을 찾는 편이 나아요.

## Figma에는 토큰이 없어요

Figma는 AI 사용량 서비스가 아니라 디자인 도구예요. 사용량이라는 개념 대신 활동이 있어요. 프로젝트 수, 파일 수, 오늘 생성·수정된 파일 수요.

이 값들은 토큰 자리에 들어가요. 대신 화면에서 단위를 붙여요. "12,400 tokens"와 "12,400 files"는 완전히 다른 이야기니까요. 규격을 하나로 합칠 때 가장 조심해야 하는 부분이 이거예요. 같은 필드에 다른 의미를 담으면, 화면에서 반드시 구분해 줘야 해요.

## 지표 정의가 먼저예요

이 편에서 얻은 교훈은 기술적인 것이 아니에요. **집계 코드를 쓰기 전에 "무엇을 세는가"를 문장으로 써야 한다**는 것이에요.

- 이번 달 총 지출 = 고정 구독료 + 추가 결제액
- 사용 가치 = 정상 요금 기준 금액. 지출이 아님
- 일별 비용 = 실제 청구 기준. 무제한 요금제는 0

이 세 문장이 없으면, 같은 숫자를 두 화면에서 다르게 계산하게 돼요. 실제로 그런 상태를 하루 동안 겪었고, 화면을 비교하면서 찾았어요.

다음 편은 마지막이에요. 서버리스 환경에서 이 데이터를 어디에 두고, 어떤 위험을 남겼는지 정리해요.
