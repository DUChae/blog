---
title: "사용량 API가 없는 서비스는 브라우저 세션으로: 5분마다 조용히 동기화하기"
description: "Cursor와 ChatGPT는 콘솔에 숫자가 있어도 사용량 API가 없었어요. 크롬 확장이 브라우저 세션을 서버로 넘기고 쿠키 해시가 바뀔 때만 전송하는 코드, 서버의 공유 시크릿·Zod 경계, 계정이 섞이던 버그를 Redis 키 설계로 고친 과정이에요."
date: 2026-05-14
tags: ["Plasmo", "크롬확장", "Redis", "세션", "Next.js"]
category: "백엔드"
series: "AI 사용량 통합 대시보드 구축기"
seriesOrder: 2
source: obsidian
---

다섯 서비스 중 둘은 사용량 API가 없었어요. Cursor와 ChatGPT예요. 콘솔에 들어가면 숫자는 보이는데, 공식 API로는 그 숫자를 받을 수 없어요. 정확히는 사용자가 가장 많이 쓰는 두 서비스에만 API가 없는 상황이었어요. 이 둘을 빼면 대시보드의 목적이 사라져요.

> **요약**
> 문제: 두 서비스는 사용량을 콘솔 화면으로만 보여 주고, API에는 노출하지 않아요.
> 결정: 크롬 확장이 브라우저 세션을 서버로 넘기고, 서버가 사용자 대신 내부 엔드포인트를 호출해요.
> 결과: 5분 주기로 세션이 갱신되고, 쿠키 해시가 바뀔 때만 전송해요. 세션은 Redis에만 저장하고 어떤 응답으로도 돌려주지 않아요.

## 세션을 옮기는 방식

브라우저에서 그 서비스에 로그인돼 있다는 것은, 그 브라우저에 유효한 세션 쿠키가 있다는 뜻이에요. 확장 프로그램은 그 쿠키를 읽어 서버로 보낼 수 있어요. 서버는 받은 쿠키로 대시보드가 쓰는 내부 엔드포인트를 호출해요.

사람이 매일 세션을 복사해 붙여 넣는 방식도 가능하지만, 며칠이면 갱신을 잊어요. 갱신을 잊으면 화면이 0원을 보여 주고, 이건 앞 편에서 피하려던 바로 그 실패예요. 그래서 손을 떼는 것을 목표로 잡았어요.

```mermaid
flowchart TD
  A[chrome.alarms 5분] --> B[대상 사이트 쿠키 읽기]
  B --> C[쿠키 문자열 해시 계산]
  C --> D{저장된 해시와 같나?}
  D -->|같음| E[전송 생략]
  D -->|다름| F[POST /api/session-sync]
  F --> G[x-sync-secret 확인]
  G --> H[Zod 검증]
  H --> I[Redis session:서비스:계정]
  F --> J[실패 시 chrome.storage에 기록]
```

## 조용한 동기화의 조건

자동 동기화에서 가장 신경 쓴 것은 **아무 일도 일어나지 않는 것처럼 보이는 것**이에요. 5분마다 같은 쿠키를 계속 올리면 서버 로그와 트래픽만 늘어요.

```typescript
function simpleHash(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;   // 32비트 정수로 유지
  }
  return String(hash);
}

const nextHash = simpleHash(cookieHeader);
if (!force && state.lastCookieHash === nextHash) {
  console.log('[Sync] No change, skipping upload');   // 요청 자체를 만들지 않아요
  return;
}
```

해시는 암호학적 해시가 아니에요. 변했는지만 알면 되니 짧은 정수 해시로 충분해요. 대신 이 값을 인증에 쓰지 않았어요. 같은 해시를 가진 다른 쿠키가 서버에 저장될 일은 없어야 하니까요.

전송은 한 곳으로 모았어요. 서비스마다 코드를 복사하지 않고 같은 함수에 서비스 이름만 바꿔 넣어요.

```typescript
const response = await fetch(syncUrl, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-sync-secret': syncSecret },
  body: JSON.stringify({
    service: 'cursor',
    cookies: cookieHeader,
    userAgent: navigator.userAgent,
    updatedAt: new Date().toISOString(),
  }),
});
```

실패는 조용히 넘기지 않아요. 전송에 실패하면 `chrome.storage.local`에 마지막 시도, 마지막 성공, 오류를 남겨요. 팝업을 열면 바로 보여요. 화면에 아무 표시가 없으면 사용자는 동기화가 되고 있는지 알 수 없어요.

주기는 5분이 기본값이고, 팝업에서 전체 또는 서비스별로 지금 동기화를 누를 수 있어요. `force` 인자가 그 경로예요. 해시가 같아도 사용자가 명시적으로 요청하면 보내요.

확장은 Plasmo로 만들었어요. 백그라운드에서 알람을 돌리고, 콘텐츠 스크립트로 로그인 상태를 읽고, 팝업에서 상태를 보여 주는 세 부분이에요.

ChatGPT는 쿠키만으로 부족했어요. 요청에 bearer 토큰이 필요해서, 콘텐츠 스크립트가 페이지의 세션 정보에서 토큰을 확보했어요. 30초마다 확인하고, 백그라운드에서도 세션 API로 대체 획득을 시도해요. 토큰은 쿠키와 함께 같은 요청으로 올라가요.

## 서버 쪽 경계

세션은 비밀번호만큼 민감해요. 이 값을 어디에 두고 누가 볼 수 있는지를 먼저 정했어요.

| 항목 | 결정 |
| --- | --- |
| 저장 위치 | Upstash Redis만. 서버 메모리·로그·응답 본문에는 남기지 않아요 |
| 인증 | 확장과 서버가 공유하는 비밀 헤더(`x-sync-secret`)를 비교해요 |
| 입력 검증 | Zod로 서비스, 쿠키, bearer, userAgent, 시각을 확인해요 |
| CORS | POST와 OPTIONS만 허용해요 |
| 노출 범위 | 세션은 조회에만 쓰고, 화면이나 API 응답으로 돌려주지 않아요 |

검증은 라우트의 첫 줄이 아니라 인증 다음 줄에 있어요. 시크릿이 틀린 요청은 본문을 읽지도 않아요.

```typescript
export async function POST(request: Request) {
  const secret = request.headers.get('x-sync-secret');
  if (secret !== process.env.SYNC_SECRET) {
    return jsonError(401, 'INVALID_SECRET', 'Invalid sync secret.');
  }

  const parsed = sessionSyncBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return jsonError(400, 'INVALID_BODY', 'Missing or invalid session fields.');
  }

  await setSyncedSession(parsed.data);
  return withCors(NextResponse.json({ ok: true, service: parsed.data.service }));
}
```

서버 모듈은 `server-only`로 경계를 그었어요. 클라이언트 컴포넌트가 Redis 클라이언트를 직접 import하면 빌드 단계에서 막혀요. 편의를 위해 세션을 브라우저로 내려보내는 방식은 이 경계 때문에 선택할 수 없었어요.

확장의 호스트 권한도 필요한 두 도메인으로만 제한했어요. 처음부터 넓게 잡으면 나중에 좁히기 어려워요.

## 계정이 섞이는 문제

회사에서 Cursor를 여러 계정으로 써요. 처음에는 계정 구분 없이 서비스 하나로 합쳤는데, 화면의 계정 수와 비용이 맞지 않았어요.

원인은 두 가지가 겹친 것이었어요. 공용 관리자 계정의 세션까지 같이 동기화됐고, 세션 키가 서비스 하나당 하나라 마지막에 동기화된 세션이 앞의 세션을 덮어썼어요.

고친 방법은 key에 계정을 넣는 것이었어요. 계정 ID는 쿠키 안에 이미 들어 있어서, 쿠키 값을 디코딩해 앞부분을 읽으면 됐어요.

```typescript
function extractAccountId(cookies: string): string | null {
  const raw = cookies.match(/<session cookie>=([^; ]+)/)?.[1];
  if (!raw) return null;
  const decoded = decodeURIComponent(raw);     // 인코딩된 구분자(::)를 먼저 풀어요
  return decoded.split('::')[0] || null;      // 앞부분이 계정 ID예요
}

const sessionKey = (service: string, accountId?: string) =>
  accountId ? `session:${service}:${accountId}` : `session:${service}`;
```

이전 형식의 키는 마이그레이션으로 흡수했어요. 조회할 때 다중 계정 키를 먼저 읽고, 레거시 키가 남아 있으면 계정 ID가 중복되지 않을 때만 목록에 더해요. 운영 중에 키 구조를 바꾸면 이전 키가 유령처럼 살아남기 때문에, 지우지 않고 읽는 쪽에서 합치는 방식을 택했어요.

이 버그는 코드가 아니라 화면 숫자를 보고 찾았어요. 계정 수와 비용이 안 맞는다는 것을 사람이 먼저 알아챘고, 테스트가 있었다면 더 빨랐을 문제예요.

## 이 방식의 위험

공식 API가 아니라 내부 엔드포인트를 쓴다는 것은, 예고 없이 동작이 바뀔 수 있다는 뜻이에요.

- 응답 구조가 바뀌면 수집이 멈춰요. 대신 Zod 검증 실패를 `SCHEMA_CHANGED`로 화면에 표시해요.
- 세션이 만료되면 다시 로그인해야 해요. 그때까지는 `SESSION_EXPIRED`가 보여요.
- 엔드포인트 이름이나 파라미터가 바뀌면 어댑터를 고쳐야 해요.

위험을 없애지는 못했어요. 대신 위험이 현실이 됐을 때 화면에서 바로 알 수 있게 했어요. 조용히 0원이 되는 것보다, 시끄럽게 실패하는 편이 낫다고 판단했어요.

하나 더 남은 문제가 있어요. 확장 번들에 들어가는 동기화 시크릿이 `PLASMO_PUBLIC_` 접두어를 달고 있어서 빌드 결과물에 그대로 인라인돼요. 확장을 설치한 사람은 그 값을 꺼낼 수 있어요. 개인용으로 쓰는 동안은 받아들였고, 팀에 배포하려면 시크릿을 프록시 API로 옮겨야 해요. 4편에서 다시 적어요.

다음 편은 이렇게 모은 숫자 중에서 가장 논쟁이 많았던 것, "무제한 요금제의 비용"이에요.
