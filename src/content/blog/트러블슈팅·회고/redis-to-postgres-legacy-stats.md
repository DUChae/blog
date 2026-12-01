---
title: "Redis 통계를 이중 집계 없이 PostgreSQL로 옮기기"
description: "자체 서버로 옮기면서 Upstash Redis에 쌓인 통계를 PostgreSQL로 옮겨야 했습니다. 문제는 Redis에 이벤트 원본이 거의 없다는 점이었습니다. 누적 숫자와 최근 로그 100줄이 전부인데, 최근 로그를 일반 이벤트로 옮기면 이미 숫자에 들어 있는 사건을 두 번 세게 됩니다.\n\nRedis에 있던 것\n\nRedis에는 전체 기간의 건별 기록이 없..."
date: 2026-11-05T03:02:11.545Z
updatedDate: 2026-11-28T11:05:46.106Z
tags: ["PostgreSQL", "Next.js", "Redis", "마이그레이션"]
draft: false
source: manual
category: "트러블슈팅·회고"
series: "미디어 최적화 서비스 구축기"
seriesOrder: 4
---

자체 서버로 옮기면서 Upstash Redis에 쌓인 통계를 PostgreSQL로 옮겨야 했습니다. 문제는 Redis에 이벤트 원본이 거의 없다는 점이었습니다. 누적 숫자와 최근 로그 100줄이 전부인데, 최근 로그를 일반 이벤트로 옮기면 이미 숫자에 들어 있는 사건을 두 번 세게 됩니다.

## Redis에 있던 것

Redis에는 전체 기간의 건별 기록이 없었습니다. 피드백 목록, 전체 누적 카운터 한 묶음, 날짜별 카운터, 방문자 집합, 그리고 최근 로그 목록만 있었습니다.

날짜별 카운터는 문서 기록으로 5월 22일부터 10월 20일까지 87일치입니다. 최근 로그는 100줄입니다.

이 숫자들은 이미 이벤트를 합산한 값입니다. 새 서버가 같은 이벤트를 다시 기록하기 시작하면, 옛 숫자와 새 기록을 어떻게 합칠지가 설계의 핵심이 됩니다.

## 합치지 않고 따로 둔다

숫자를 이벤트 행으로 풀면 파일명도 사용자도 시각도 없는 가짜 행을 수백 개 만들어야 합니다. 계획서에도 이 이유로 합치지 않기로 적었습니다.

대신 옛 숫자는 테이블 두 개에 그대로 보존합니다. 날짜별 합계는 `analytics_legacy_daily`, 전체 누적은 `analytics_legacy_totals`입니다. 누적 테이블은 행이 정확히 하나만 있도록 만들었고, 아래는 스키마를 줄인 것입니다.

```sql
CREATE TABLE IF NOT EXISTS analytics_legacy_totals (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  page_views BIGINT NOT NULL DEFAULT 0,
  -- 나머지 카운터 열
);
```

`id`가 `true`만 허용되고 기본키라서 두 번째 행을 넣을 수 없습니다. 새 이벤트는 `analytics_events`에 쌓고, 조회할 때 두 곳을 더합니다.

```sql
SELECT days.date,
       COALESCE(l.page_views, 0) + COALESCE(e.page_views, 0) AS page_views
FROM days
LEFT JOIN analytics_legacy_daily l ON l.date = days.date
LEFT JOIN events e ON e.date = days.date
```

날짜 계산은 모두 UTC로 합니다. 코드 주석에 따르면 Redis 카운터가 UTC 날짜를 키로 썼기 때문입니다.

## 최근 로그는 보여 주되 세지 않는다

최근 로그 100줄은 대시보드 목록에 보이던 것이라 옮길 이유가 있었습니다. 다만 이 이벤트들은 이미 legacy 카운터에 들어 있으므로 다시 세면 안 됩니다.

그래서 `analytics_events`에 넣되 `is_legacy` 플래그를 켭니다. 합계와 추이를 구하는 쿼리는 `WHERE NOT is_legacy`로 이 행들을 빼고, 최근 로그 목록 쿼리에는 이 조건이 없습니다. 같은 테이블의 행을 쿼리마다 다르게 취급하는 셈입니다.

## 이전 스크립트

이전은 일회성 스크립트로 했습니다. 옵션은 두 개입니다.

`--dry-run`은 Redis만 읽고 개수와 샘플을 출력합니다. `--reset`은 대상 테이블을 비우고 시작하며, 새 서버에 실제 데이터가 쌓이기 전 마지막 실행에만 쓰는 용도입니다.

쓰기는 한 트랜잭션으로 묶었습니다. 중간에 실패하면 롤백하고 아무것도 쓰지 않았다고 출력합니다.

```javascript
await client.query("BEGIN");
try {
  await writePostgres(client, data);
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
}
```

`--reset` 없이도 반복 실행할 수 있습니다. 피드백과 방문자는 `ON CONFLICT`로 건너뛰고, 날짜별 합계와 누적은 덮어쓰고, legacy 로그는 지우고 다시 넣습니다.

Redis를 읽는 쪽에는 방어가 몇 가지 있습니다. Upstash가 JSON을 자동으로 풀어 주기 때문에 목록의 항목이 문자열일 수도 객체일 수도 있어서 둘 다 받습니다.

형식이 맞지 않는 항목은 건너뛰고 몇 개를 건너뛰었는지 출력합니다. `SCAN`은 같은 키를 여러 번 돌려줄 수 있어서 집합으로 중복을 걸러냅니다.

## 검증은 어디까지 했나

커밋이 끝나면 `verify`가 Redis 값과 PostgreSQL 값을 나란히 출력합니다. 피드백 행 수, 방문자 수, 날짜 키 수, 최근 로그 수, 그리고 누적 카운터 여섯 개와 절약한 바이트 수를 비교합니다.

날짜별 숫자는 하나하나 비교하지 않고 개수만 봅니다. 그리고 검증이 커밋 뒤에 돌기 때문에 불일치가 나와도 롤백하지 않고 출력만 합니다. `--reset` 없이 돌리면 새 서버의 데이터 때문에 PostgreSQL 쪽이 더 클 수 있다고 스크립트가 직접 안내합니다.

## 과거 데이터가 잃은 것

얻은 것은 저장소를 바꾸면서도 조회 함수가 두 곳을 더해 같은 모양의 응답을 만든다는 점입니다. 과거 통계를 위조하지 않았고, 스크립트는 실패하면 아무것도 쓰지 않도록 만들었고, 드라이런으로 미리 읽어 볼 수 있었습니다.

포기한 것은 과거 데이터의 해상도입니다. 옛 통계는 날짜별 합계뿐이라 도구별이나 사용자별로 나눠 볼 수 없습니다.

쿼리도 복잡해졌습니다. 새 집계 쿼리를 추가할 때 `NOT is_legacy` 조건을 빼먹으면 이중 집계가 되는데, 이를 막아 주는 장치는 없고, 자동화 테스트도 없습니다.

---

*이 글은 원래 Velog에 2026-11-05에 올린 글입니다. 원문: [Redis 통계를 이중 집계 없이 PostgreSQL로 옮기기](https://velog.io/@du-log/redis-to-postgres-legacy-stats)*
