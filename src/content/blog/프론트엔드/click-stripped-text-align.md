---
title: "글을 누르기만 했는데 정렬이 지워졌어요, 흔들리는 시험이 실제 버그였어요"
description: "가끔 실패하던 정렬 시험을 다시 돌려 넘기지 않고 원인을 찾았더니, 글을 누를 때 편집기가 내는 빈 update를 입력으로 착각하고 있었어요. 6편에서 쓴 전제가 틀렸던 이야기예요."
date: 2026-12-16
tags: ["Tiptap", "Puck", "React", "Playwright", "트러블슈팅"]
category: "프론트엔드"
series: "웹빌더 에디터 재구축기"
seriesOrder: 8
source: obsidian
---

전체 시험을 돌리면 정렬 시험 하나가 가끔 실패했어요. 다시 돌리면 통과해서 넘어갈 수도 있었어요. 4편에서 흔들리는 시험이 실제 글 유실이었던 적이 있어서, 이번에도 다시 돌리기 전에 원인부터 찾게 했어요.

> **요약**
> 문제: 정렬이 든 예전 글을 누르고 바로 저장하면 정렬 스타일이 빠졌어요. 같은 시험을 20번 돌리면 6번 실패했어요.
> 원인: 글을 누를 때 편집기가 문서는 그대로인 update를 내는데, 저장 직전 입력을 챙기는 코드가 이것을 입력으로 봤어요.
> 해결: 문서가 실제로 바뀐 update만 기억하게 한 줄 고쳤어요. 같은 시험이 20번 모두 통과했어요.

## 20번 중 6번, 정렬이 빠져 있었어요

실패하는 시험은 6편에서 만든 것이에요. 가운데 정렬이 든 예전 글을 넣고, 그 글을 누른 뒤 저장해서 저장본이 처음과 같은지 봐요.

같은 시험만 20번 돌렸더니 14번 통과, 6번 실패였어요. 실패한 6번은 모두 같은 모양이었어요.

| | 저장된 글 |
| --- | --- |
| 넣은 글 | `<p style="text-align: center">첫째</p>` |
| 실패한 저장본 | `<p>첫째</p>` |

사용자는 글을 누르기만 했고 한 글자도 치지 않았어요. 그런데 저장본이 바뀌었으니 시험의 기다림 문제가 아니라 실제 사용자에게도 날 수 있는 버그였어요. 시험은 그대로 두고 원인을 찾기로 했어요.

## 누르기만 해도 update가 왔어요

6편에서 붙인 코드부터 다시 봤어요. Puck 글 편집기는 입력을 50ms 미뤄 저장 데이터로 넘기기 때문에, 저장 버튼이 "방금 입력한 편집기"의 HTML을 직접 읽어 넣어요. 방금 입력했는지는 Tiptap의 `onUpdate`로 알아요.

6편에는 이렇게 적었어요. Puck은 데이터를 편집기에 넣을 때 `emitUpdate: false`를 쓰니, `onUpdate`는 사용자가 친 입력에만 불린다고요. 이 전제가 틀려 있었어요.

임시 로그를 넣고 20번 돌려 봤어요. 정렬이 빠진 3번은 모두 저장 버튼의 덮어쓰기에서 일어났어요. 그리고 `onUpdate` 100번은 전부 사용자 입력이 아니라 `setEditable`에서 왔어요.

Tiptap 3.35.2의 `setEditable`은 이렇게 생겼어요. 실제 코드를 단순화했어요.

```js
setEditable(editable, emitUpdate = true) {
  this.setOptions({ editable });
  if (emitUpdate) this.emit("update", { editor: this, transaction: this.state.tr });
}
```

두 번째 인자의 기본값이 `true`라서, 편집 가능 여부만 바꿔도 update가 나가요. Puck은 글을 누를 때 `editor.setEditable(editable)`을 부르고요. 그래서 누르기만 해도 "방금 입력함"으로 기록됐어요.

아래 그림에서 실제 입력 없이 덮어쓰기까지 가는 길을 봐 주세요.

```mermaid
sequenceDiagram
  participant U as 사용자
  participant P as Puck
  participant T as 글 편집기
  participant S as 저장 버튼
  U->>P: 글 누르기
  P->>T: setEditable 호출
  T->>T: 문서 변경 없는 update
  Note over T: 방금 입력함으로 기록
  U->>S: 300ms 안에 저장
  S->>T: getHTML 읽기
  Note over S: 정렬이 빠진 HTML로 덮어씀
```

편집기가 돌려주는 HTML에 정렬이 없는 이유는 6편과 같아요. 이 에디터는 정렬을 서식 도구에서 끄고 꾸미기 값 한 곳에서만 정해서, 편집기가 예전 글의 정렬 스타일을 읽지 않아요. 누른 뒤 300ms 안에 저장하면 그 HTML이 원래 글을 덮었어요.

20번 중 6번만 실패한 것도 이걸로 설명돼요. 시험은 누르고 곧바로 저장하는데, 300ms 안에 들어가느냐가 그때그때 달랐어요.

## 문서가 바뀐 update만 기억했어요

Tiptap의 update에는 트랜잭션이 함께 와요. 사용자가 친 입력은 늘 문서를 바꾸고, `setEditable`이 보내는 빈 트랜잭션은 바꾸지 않아요. 그래서 `docChanged`일 때만 기억하게 했어요.

```diff
 const trackFocus = Extension.create({
   name: "trackFocus",
-  onUpdate() { lastTyped = { editor: this.editor, at: Date.now() }; },
+  // setEditable도 문서 변경 없이 update를 내므로 실제로 바뀐 입력만 기억한다.
+  onUpdate({ transaction }) {
+    if (transaction.docChanged) lastTyped = { editor: this.editor, at: Date.now() };
+  },
 });
```

Puck 쪽에서 `setEditable(editable, false)`로 부르게 하는 방법도 생각할 수 있지만, 그건 Puck 코드를 고쳐야 해요. 우리 확장 안에서 끝나는 쪽을 골랐어요.

이 수정으로 바뀌는 것은 "입력으로 셀지"뿐이에요. 6편의 두 시험, 치자마자 저장하면 마지막 글자가 들어가는지와 한글 조합 흉내 시험은 실제 입력이 문서를 바꾸므로 그대로 통과해야 해요. 그래서 그 둘도 같이 다시 돌렸어요.

## 20번 모두 통과했어요

| | 고치기 전 | 고친 뒤 |
| --- | --- | --- |
| 정렬이 든 예전 글 누르고 저장 (20번) | 14번 통과, 6번 실패 | 20번 모두 통과 |
| 치자마자 저장, 한글 조합, 저장과 발행 시험 (각 3번) | 통과 | 90번 모두 통과 |

Linux Chromium에서 Playwright로 돌린 결과예요. 재현, 임시 로그, 수정은 이 프로젝트에서 일을 나눠 맡은 AI 코딩 에이전트들이 했어요.

6편에 "사용자 입력에만 불린다"고 쓴 문장은 이번에 틀린 것으로 확인됐어요. 데이터를 넣는 `setContent`만 보고, 같은 편집기에 다른 경로로 update가 나갈 수 있는지는 확인하지 않았던 거예요. 이 수정도 Tiptap 3.35.2와 Puck 0.24.2에서 확인한 것이라, 둘을 올릴 때 다시 봐야 해요.

다음 편은 메뉴 링크를 이름이 아니라 번호로 저장하기로 한 결정 이야기예요.
