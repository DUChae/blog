---
title: "다섯 개 콘솔을 한 화면으로: 서로 다른 사용량 응답을 하나의 규격에 담기"
description: "OpenAI·Gemini·Cursor·ChatGPT·Figma의 사용량과 비용을 한 화면에 모은 대시보드예요. 인증도 응답 형식도 다른 다섯 서비스를 하나의 ServiceUsage 규격으로 정규화한 코드, 조회 실패를 0원이 아니라 오류 코드로 돌려주는 이유, Zod로 비공식 응답을 검증한 방식을 정리했어요."
date: 2026-05-11
tags: ["Next.js", "TypeScript", "API", "정규화", "대시보드"]
category: "백엔드"
series: "AI 사용량 통합 대시보드 구축기"
seriesOrder: 1
source: obsidian
---

"이번 달에 AI에 얼마를 썼을까." 팀에서 쓰는 서비스가 다섯 개인데, 이 질문에 답하려면 콘솔을 다섯 번 열어야 했어요. 게다가 콘솔은 서비스별 지표만 보여 줘요. 월 구독료와 종량 과금을 합친 총액은 어디에도 없어요.

그래서 한 화면에서 보는 대시보드를 만들었어요. 17일 동안 59커밋, 배포 38회로 끝냈고, 결과물은 다음 달 지출 예정액과 서비스별 추이를 보여 줘요.

> **요약**
> 문제: 다섯 서비스의 인증·응답 형식이 다르고, 구독료와 추가 결제액을 합친 총액을 보여 주는 곳이 없어요.
> 결정: 서비스별 어댑터가 하나의 `ServiceUsage` 규격을 채우게 하고, 조회 실패는 0원이 아니라 오류 코드로 돌려줘요.
> 결과: 5개 서비스, API 라우트 9개, TS/TSX 37개 파일 4,482줄. 화면은 서비스별 분기 없이 같은 컴포넌트로 그려요.

## 콘솔이 답하지 못하는 질문

서비스를 하나씩 열어 보면 이런 것들이 보여요.

| 서비스 | 콘솔에서 볼 수 있는 것 | 콘솔에 없는 것 |
| --- | --- | --- |
| OpenAI | 조직 단위 토큰·모델별 사용량, 결제 내역 | 구독료와 함께 본 총액 |
| Gemini | 프로젝트 단위 토큰 사용량 | 다른 서비스와 합친 금액 |
| Cursor | 계정별 사용 이벤트와 요청 수 | 실제 결제액과 사용 가치의 구분 |
| ChatGPT | 워크스페이스 사용량 | 코드 CLI와 웹 사용의 구분 |
| Figma | 프로젝트·파일 활동 | 사용량이라는 개념 자체 |

지표의 단위도 의미도 달라요. 그래서 화면부터 만들면 서비스마다 다른 카드가 다섯 개 생기고, 요약 화면은 그중 아무것도 대표하지 못해요. 순서를 뒤집었어요. **화면보다 규격을 먼저 정했어요.**

## 하나의 규격, ServiceUsage

모든 서비스가 같은 모양의 객체를 돌려주게 했어요. 채울 수 있는 값만 채우고, 나머지는 비워 둬요.

```typescript
export type ServiceId = 'openai' | 'gemini' | 'cursor' | 'figma' | 'chatgpt';

export type ErrorCode =
  | 'NOT_CONFIGURED' | 'INVALID_KEY' | 'SESSION_EXPIRED' | 'SCHEMA_CHANGED'
  | 'RATE_LIMIT' | 'NO_USAGE_API' | 'PLAN_REQUIRED' | 'UNKNOWN';

export interface ServiceUsage {
  service: ServiceId;
  connected: boolean;
  error?: ErrorCode;          // 실패도 값이에요. 빈 배열이 아니라 이유가 담겨요
  errorMessage?: string;
  cost: {
    today: number;
    thisMonth: number;
    included: number;      // 구독 혜택으로 덮인 가치
    onDemand: number;      // 실제 추가 결제액
    subscription: number;  // 계정당 고정 구독료
  };
  tokens: { input: number; output: number; total: number; limit?: number };
  requests: number;
  models: ModelUsage[];
  dailyHistory: DailyUsage[];   // { date, inputTokens, outputTokens, requests, cost }
  accounts?: AccountUsage[];    // 여러 계정을 쓰는 서비스만
  figma?: FigmaUsage;           // 사용량이 아니라 활동인 서비스만
}
```

이 규격 하나로 요약 카드, 서비스 상세, 차트, 기간 선택이 모두 같은 데이터를 써요. 서비스를 추가할 때 화면 코드는 거의 바뀌지 않아요. 라우트의 서비스 목록에 한 줄을 넣고 어댑터를 하나 더 쓰면 돼요.

```typescript
const fetchers = {
  openai: fetchOpenaiUsage,
  gemini: fetchGeminiUsage,
  figma: fetchFigmaUsage,
  chatgpt: fetchChatgptUsage,
} satisfies Record<Exclude<ServiceId, 'cursor'>, (range?: UsageRange) => Promise<ServiceUsage>>;
```

`satisfies`를 쓴 이유는 서비스 이름 오타를 컴파일 단계에서 잡기 위해서예요. 어댑터를 하나 빼먹으면 여기서 바로 걸려요. 서비스가 다섯에서 여섯으로 늘어도 화면이 아니라 이 표를 먼저 보면 돼요.

규격을 하나로 합치면 생기는 문제도 있어요. 의미가 다른 값을 같은 필드에 담게 되거든요. Figma에는 토큰이 없어서 파일 수를 `tokens` 자리에 넣었어요. 대신 화면에서는 단위를 항상 붙여서 보여 줘요. 숫자만 크게 보여 주면 사용자는 그게 토큰인지 파일 수인지 알 수 없어요.

## 다섯 개의 어댑터

정규화의 실제 작업은 어댑터마다 달라요. 같은 "이번 달 토큰"을 구해도 방법이 전부 달라요.

| 서비스 | 인증 | 수집 방식 | 까다로운 점 |
| --- | --- | --- | --- |
| OpenAI | 조직 관리자 키 | 조직 사용량 API, 일 단위 버킷, 모델 그룹 | 페이지네이션과 스키마 불일치 |
| Gemini | 서비스 계정 또는 API 키 | Cloud Monitoring 시계열 또는 자체 프록시 로그 | 두 경로의 값이 다를 수 있음 |
| Cursor | 세션 쿠키 | 대시보드 내부 엔드포인트 4개, 이벤트 1,000건 단위 최대 20페이지 | 공식 API 없음 |
| ChatGPT | 세션과 bearer | 대화 수와 일별 워크스페이스 사용량 | CLI와 웹 구분 |
| Figma | 액세스 토큰 | 활동 로그, 팀 프로젝트, 프로젝트 파일 | 사용량이 아니라 활동 |

OpenAI 어댑터를 예로 들면, 응답 검증과 오류 구분이 어댑터의 절반이에요. 집계 코드보다 이쪽이 길어요.

```typescript
const UsagePageSchema = z.object({
  data: z.array(UsageBucketSchema),
  has_more: z.boolean().optional(),
  next_page: z.string().nullable().optional(),
});

const parsed = UsagePageSchema.safeParse(await response.json());
if (!parsed.success) {
  return emptyUsage('openai', 'SCHEMA_CHANGED', 'OpenAI Usage API 응답 구조가 변경되었습니다.');
}
buckets.push(...parsed.data.data);
page = parsed.data.has_more ? parsed.data.next_page : null;
```

비공식 경로도 같은 규칙을 따라요. 파싱에 성공했다고 그 값이 맞다고 가정하지 않고, Zod 스키마를 통과한 값만 집계에 넣어요. 스키마가 깨지면 실패로 돌려주고, 절반만 맞는 응답을 반쯤 믿는 일은 하지 않아요.

```mermaid
flowchart LR
  A[GET /api/usage/all] --> B[메모리 캐시 확인]
  B -->|없음| C[어댑터 5종 호출]
  C --> D[ServiceUsage 정규화]
  D --> E[Redis 이력과 날짜 키로 병합]
  E --> F[캐시 저장]
  B -->|있음| G[응답]
  F --> G
  G --> H[요약·상세·차트]
```

## 실패를 0원으로 보이지 않게

가장 위험한 실패는 오류가 아니라 **정상처럼 보이는 0**이에요. 세션이 만료돼서 조회에 실패했는데 화면에 0원이 뜨면, 사용자는 이번 달에 AI를 안 썼다고 믿어요.

그래서 어댑터는 예외를 삼키지 않아요. 실패하면 빈 사용량에 오류 코드와 메시지를 담아 돌려줘요.

```typescript
export function emptyUsage(
  service: ServiceId,
  error: ErrorCode = 'NOT_CONFIGURED',
  errorMessage = 'API credential is not configured.'
): ServiceUsage {
  return {
    service, connected: false, error, errorMessage,
    cost: { today: 0, thisMonth: 0, included: 0, onDemand: 0, subscription: 0 },
    tokens: { input: 0, output: 0, total: 0 },
    requests: 0, models: [], dailyHistory: [], accounts: [],
  };
}
```

`connected: false`가 핵심이에요. 화면은 이 값을 먼저 보고 0원 대신 오류를 그려요. 숫자를 그리기 전에 상태를 보게 만든 거예요.

| 상황 | 코드 | 화면 |
| --- | --- | --- |
| 세션 만료, 권한 없음 | `SESSION_EXPIRED` | 서비스 카드에 다시 로그인 안내 |
| 호출 한도 | `RATE_LIMIT` | 잠시 뒤 재시도 안내 |
| 응답 구조 변경 | `SCHEMA_CHANGED` | 수집기를 점검해야 한다는 표시 |
| 네트워크·타임아웃 | `UNKNOWN` | 조회 실패 표시 |

오류 코드는 여덟 개로 정리했어요. 중요한 건 개수가 아니라, 화면에서 원인을 구분할 수 있느냐예요. "조회 실패"만 보여 주면 사용자는 아무것도 할 수 없어요.

## 17일의 순서

| 시기 | 한 일 |
| --- | --- |
| 1주차 | 데이터 소스 조사, OpenAI·Gemini 어댑터, 통합 요약 화면 |
| 2주차 | Cursor·ChatGPT 세션 수집, 확장 프로그램, 계정 분리 |
| 3주차 | 비용 지표 정의 수정, Figma 활동, 오류 코드 정리 |

되돌아보면 순서가 좋았어요. 화면을 먼저 만들었다면 지표 정의를 바꿀 때마다 화면을 다시 만들어야 했을 거예요. 규격을 먼저 고정하니 지표 정의가 바뀌어도 어댑터만 고치면 됐어요.

한 가지는 처음부터 잘못했어요. 화면에서 결제액과 사용 가치를 같은 "비용"으로 다뤘어요. 그 문제는 3편에서 다뤄요.

다음 편은 이 중에서 가장 손이 많이 간 부분이에요. 사용량 API가 아예 없는 두 서비스를 브라우저 세션으로 수집한 이야기예요.
