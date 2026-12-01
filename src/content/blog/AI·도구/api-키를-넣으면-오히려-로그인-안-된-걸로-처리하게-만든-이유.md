---
title: "API 키를 넣으면 오히려 로그인 안 된 걸로 처리하게 만든 이유"
description: "AI를 부르는 가장 쉬운 방법은 API 키예요. 그런데 이 앱은 API 키가 환경에 있으면 지우고 CLI를 실행합니다. 키로 로그인된 CLI는 아예 \"로그인 안 됨\"으로 보여 줘요.\n\n> 문제: 로컬 도구가 AI를 부르는 방법으로 API 키와 CLI 구독 로그인이 있었"
date: 2026-11-25T04:09:42.404Z
updatedDate: 2026-11-29T00:03:44.051Z
tags: ["AI", "Claude Code", "CLI", "Codex", "Node.js"]
draft: false
source: manual
category: "AI·도구"
series: "AI 문서 생성기 구축기"
seriesOrder: 2
---

AI를 부르는 가장 쉬운 방법은 API 키예요. 그런데 이 앱은 API 키가 환경에 있으면 지우고 CLI를 실행합니다. 키로 로그인된 CLI는 아예 "로그인 안 됨"으로 보여 줘요.

> 문제: 로컬 도구가 AI를 부르는 방법으로 API 키와 CLI 구독 로그인이 있었어요.
> 결정: 이미 설치된 CLI를 비대화형으로 실행하고, API 키 경로는 막았어요.
> 결과: 엔진은 Claude Code, Codex CLI, Antigravity CLI 셋이 남았고, 키 관련 환경 변수 17개를 실행할 때마다 지워요.

## 처음 붙인 엔진은 둘이었어요

앱을 만든 첫날 붙인 엔진은 Claude Code(`claude -p`)와 Codex CLI(`codex exec`)였어요. 둘 다 터미널에서 대화 없이 한 번 실행하고 결과를 돌려주는 모드가 있어요.

CLI를 쓰면 좋은 점이 하나 더 있었어요. AI가 프로젝트 폴더를 직접 읽을 수 있다는 거예요. 파일을 앱이 골라서 프롬프트에 붙이지 않아도, CLI가 알아서 찾아 읽습니다.

## 구독 로그인만 쓰기로 했어요

같은 날 Gemini CLI를 붙이면서 방향을 정했어요. 커밋 메시지 제목이 "구독 로그인 전용으로 전환"이에요. 실제 코드는 이렇게 생겼어요(단순화).

```diff
+export const API_KEY_ENV = [
+  "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", /* 외 14개 */
+];
+
+function cliEnv(extra) {
+  const env = { ...process.env };
+  for (const k of API_KEY_ENV) delete env[k];
+  return { ...env, ...extra };
+}
```

목록에는 키뿐 아니라 Bedrock, Vertex 같은 클라우드 과금 경로를 켜는 변수도 있어요. 하나라도 남아 있으면 CLI가 구독 대신 그쪽으로 갈 수 있어서 같이 지웁니다. 로그인 확인 테스트 9개도 이 커밋에 함께 들어갔어요.

## 엔진은 여러 번 바뀌었어요

엔진 목록은 일주일 동안 계속 바뀌었어요. 커밋 순서대로 보면 이래요.

| 날짜 | 변화 |
| --- | --- |
| 10월 14일 | Claude Code, Codex CLI, Gemini CLI |
| 10월 15일 | Gemini 앱 안 로그인 추가 |
| 10월 20일 | Cursor 추가 |
| 10월 21일 | Cursor 삭제, Gemini 자리를 Antigravity CLI로 교체 |

Cursor를 붙였다 뺀 이유는 커밋에 남아 있지 않아요. 바꾼 커밋에서 Gemini용 훅 파일이 지워지고 Antigravity 테스트가 새로 생긴 것만 확인할 수 있습니다.

## 엔진마다 읽기 권한을 따로 막아요

CLI마다 권한을 거는 방법이 달라요. 그래서 엔진별 처리가 따로 있어요.

- Claude Code는 `--allowedTools`로 읽기, 찾기와 `git log`, `git status` 같은 조회 명령만 허용해요.
- Codex는 읽기만 하는 작업에서 `--sandbox read-only`, 초안을 쓸 때는 초안 폴더 안에서만 쓰기를 허용해요.
- Antigravity는 실행할 때마다 임시 설정 폴더에 권한 파일을 만들어 넘겨요.

## 얻은 것과 포기한 것

얻은 건 키 관리가 없다는 거예요. 앱 어디에도 키를 저장하지 않고, 앱이 실행하는 CLI는 환경에 남아 있던 키로 과금되지 않아요. CLI가 파일을 직접 읽으니 앱이 파일 내용을 프롬프트에 붙일 필요도 없어요.

포기한 건 일관성이에요. CLI마다 출력 형식, 로그인 확인 방법, 권한 설정이 다 달라서 `engines.ts`에 엔진별 분기가 쌓였어요. CLI가 업데이트되면 깨질 수 있다는 부담도 있습니다.

다음 편은 남의 팀 저장소에 합류할 때 팀 문서를 건드리지 않는 이야기예요.

---

*이 글은 원래 Velog에 2026-11-25에 올린 글입니다. 원문: [API 키를 넣으면 오히려 로그인 안 된 걸로 처리하게 만든 이유](https://velog.io/@du-log/api-키를-넣으면-오히려-로그인-안-된-걸로-처리하게-만든-이유)*
