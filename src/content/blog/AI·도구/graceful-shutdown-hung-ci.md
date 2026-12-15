---
title: "Node 서버에 종료 신호 처리를 넣었더니 CI가 30초에 걸려 멈췄어요"
description: "컨테이너에서 PID 1로 도는 Node 서버가 SIGTERM을 무시하던 문제를 고치려고 server.close()를 넣었어요. 그런데 서버를 띄웠다 끄는 브라우저 테스트가 가끔 30초 제한에 걸렸어요. 재현하고 원인을 좁혀 3초 뒤 남은 연결을 끊게 고친 기록과, 그 김에 CI를 5분에서 2분 38초로 줄인 이야기예요."
date: 2026-12-15
tags: ["Node.js", "Docker", "Playwright", "CI"]
category: "AI·도구"
series: "챗봇 구축기"
seriesOrder: 16
source: obsidian
---

서버 종료 처리를 넣은 PR의 CI가 관리자 대시보드 테스트 하나에서 실패했어요. 에러는 "Test timeout of 30000ms exceeded" 한 줄뿐이었고, 로컬에서 전체 테스트를 돌렸을 때는 통과했던 테스트예요.

> 문제. 종료 신호를 받으면 `server.close()`로 끝내게 했더니, 서버를 띄웠다 끄는 브라우저 테스트가 가끔 30초에 걸렸어요.
> 원인. 종료를 시작한 순간 아직 쓰이고 있던 연결이 있으면 `server.close()`가 끝나지 않았어요.
> 결과. 3초 뒤 남은 연결을 끊게 하자 로컬 8번 중 5번 실패하던 테스트가 8번 모두 통과했어요. 그 김에 CI 전체 시간도 5분 남짓에서 2분 38초로 줄였어요.

## 왜 종료 처리를 넣었나

챗봇 서버는 Docker 컨테이너에서 `CMD ["node", "server/main.ts"]`로 떠요. 이렇게 띄우면 Node가 컨테이너 안의 PID 1이 돼요. 리눅스는 PID 1에 처리기가 없는 신호의 기본 동작을 적용하지 않아서, `docker stop`이 보내는 SIGTERM을 Node가 그냥 무시해요. 그러면 Docker는 10초를 기다린 뒤 SIGKILL로 강제 종료해요.

운영에서 이 10초를 직접 재 보지는 않았어요. 점검 목록에 "SIGTERM 미처리"가 있었고, 강제 종료는 진행 중인 요청과 SQLite 연결을 정리하지 못하니 고치기로 했어요.

처음 넣은 처리는 아래 예시와 같은 흔한 방식이에요. 실제 코드가 아니라 같은 구조로 일반화한 예시예요.

```ts
// 예시: Node http 서버의 흔한 종료 처리
import { createServer } from "node:http";

const server = createServer(handler);
server.listen(3000);

process.once("SIGTERM", () => {
  // 새 연결을 받지 않고, 열린 연결이 모두 끝나면 콜백이 불린다
  server.close(() => {
    db.close();
    process.exit(0);
  });
  // 지금 쉬고 있는 keep-alive 연결은 바로 닫는다
  server.closeIdleConnections();
});
```

로컬에서 서버를 띄우고 SIGTERM을 보내니 21ms 만에 종료 코드 0으로 끝났어요.

## 실패한 테스트는 서버를 직접 띄웠다 꺼요

실패한 대시보드 테스트는 테스트 안에서 서버 프로세스를 따로 띄워요. 가짜 AI 게이트웨이를 붙이고 질문 다섯 개를 보낸 뒤, 브라우저로 관리자 화면에 들어가 숫자를 확인해요. 마지막에는 `finally`에서 서버를 꺼요.

테스트 구조를 일반화하면 이래요.

```ts
// 예시: 테스트에서 서버 프로세스를 띄웠다 끄는 패턴
const child = spawn(process.execPath, ["server.js"]);
try {
  // 요청을 보내고 브라우저로 화면을 확인한다
} finally {
  child.kill(); // SIGTERM
  await once(child, "exit"); // 서버 프로세스가 끝날 때까지 기다린다
}
```

같은 테스트를 로컬에서 작업자 하나로 8번 돌리자 5번이 약 30초에서 시간 초과로 실패했어요. 실패 순간의 화면 스냅샷에는 대시보드 숫자가 기대값대로 다 그려져 있었어요. 확인 단계는 지나갔고, 서버가 꺼지기를 기다리는 `await exited`에서 멈춘 거예요.

## 첫 가설은 틀렸어요

처음엔 keep-alive 연결을 의심했어요. 브라우저가 열어 둔 연결 때문에 `server.close()`가 안 끝난다고 봤어요. 그래서 keep-alive 에이전트로 요청 하나를 보내고, 연결을 열어 둔 채 SIGTERM을 보내 봤어요. 결과는 21ms 만에 정상 종료였어요. 쉬고 있는 연결은 `closeIdleConnections()`가 이미 닫고 있었던 거예요.

남은 경우는 종료를 시작한 그 순간에 쉬고 있지 않던 연결이에요. `closeIdleConnections()`는 부른 순간에 쉬는 연결만 닫아요. 그 뒤에 쉬게 된 연결이나 계속 쓰이는 연결은 그대로 남고, `server.close()`는 그 연결들이 끝나기를 기다려요. 관리자 화면이 그때 어떤 요청을 하고 있었는지까지는 확인하지 못했어요. 그래서 이 부분은 추정이에요. 다만 아래 수정으로 결과가 바뀐 것은 측정했어요.

## 3초 기다린 뒤 남은 연결을 끊어요

고친 것은 한 줄이에요. 앞의 예시에 대면 이렇게 돼요.

```diff
 process.once("SIGTERM", () => {
   server.close(() => {
     db.close();
     process.exit(0);
   });
   server.closeIdleConnections();
+  // 계속 쓰이는 연결이 있으면 close가 끝나지 않으므로 잠시 뒤 남은 연결을 끊는다
+  setTimeout(() => server.closeAllConnections(), 3_000).unref();
 });
```

처음부터 `closeAllConnections()`를 부르면 진행 중인 요청까지 끊겨요. 그래서 3초를 기다려요. Docker가 강제 종료하기 전 10초 안에 들어가는 값이에요. 타이머에 `unref()`를 붙여서, 그 전에 모든 연결이 끝나면 타이머가 프로세스를 붙잡지 않게 했어요.

| | 고치기 전 | 고친 뒤 |
| --- | --- | --- |
| 대시보드 테스트 8번(로컬, 작업자 1) | 5번 실패(약 30초 시간 초과) | 8번 통과 |
| PR CI | 실패 | 통과 |

## 그 김에 CI도 줄였어요

실패 원인을 찾으면서 CI 단계별 시간을 봤어요. 전체 5분 남짓 중 브라우저 테스트가 245초였어요. 파일 안의 테스트는 차례로만 돌았고, 작업자 수도 기본값이었어요.

바꾼 것은 설정 세 줄이에요. 파일 안의 테스트도 나눠 돌리게 하고, CI 작업자를 4개로 늘렸어요. 공유 서버 DB에 기록을 넣는 관리자 테스트 파일만 지금처럼 차례로 돌게 남겼어요. 그리고 CI에서는 실패한 테스트를 한 번 다시 돌려요.

```ts
// 예시: Playwright 설정
export default defineConfig({
  fullyParallel: true, // 파일 안의 테스트도 나눠 돌린다
  workers: process.env.CI ? 4 : undefined,
  retries: process.env.CI ? 1 : 0,
});

// 공유 상태를 쓰는 테스트 파일 맨 위
test.describe.configure({ mode: "default" }); // 이 파일만 차례로
```

결과는 이랬어요. 로컬에서 CI 설정 그대로 두 번 돌려 83개가 모두 통과했고, 4.3분이 1.7분이 됐어요. PR CI는 전체 2분 38초였고 브라우저 테스트는 1.5분이었어요. 재시도한 테스트는 없었어요.

재시도는 양날의 칼이에요. 이번 종료 문제처럼 가끔 실패하는 테스트가 다시 돌아 통과하면 PR은 막히지 않아요. 원인을 알려 주는 신호가 "flaky" 표시 하나로 줄어드는 거예요. 그래서 CI 결과의 flaky 표시를 가끔 확인해야 해요.

종료 처리는 아직 운영에 배포하지 않았어요. `docker stop`이 실제로 몇 초 만에 끝나는지는 배포 때 확인할 거예요.
