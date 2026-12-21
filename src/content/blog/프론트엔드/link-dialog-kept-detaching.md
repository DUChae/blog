---
title: "링크 창의 넣기 단추가 60초 동안 눌리지 않았어요, 서식 도구가 두 벌이었어요"
description: "글 서식 도구에 링크 단추와 Ctrl+K를 붙였더니 창이 두 개 뜨고, 넣기 단추는 누르려 할 때마다 화면에서 떨어져 나갔어요. 같은 편집기에 서식 도구가 두 벌 붙어 있었고, 창이 다시 그려지는 도구 안에 살고 있었어요."
date: 2026-12-21
tags: ["Puck", "Tiptap", "React", "Playwright", "웹빌더"]
category: "프론트엔드"
series: "웹빌더 에디터 재구축기"
seriesOrder: 15
source: obsidian
---

제목과 글 안에 링크를 걸 수 있게 서식 도구에 "링크" 단추를 붙였어요. 단추를 누르면 작은 창이 뜨고, 주소를 고른 뒤 "넣기"를 누르면 끝나는 기능이에요. 그런데 시험을 돌리자 창이 두 개 뜨더니, 하나로 줄인 뒤에는 "넣기" 단추를 60초 동안 누르지 못하고 시험이 끝났어요.

> **요약**
> 문제: Ctrl+K 한 번에 링크 창이 두 개 뜨고, 창 안의 단추는 누르려 할 때마다 DOM에서 떨어져 나갔어요.
> 원인: 같은 편집기에 서식 도구가 두 벌(오른쪽 패널, 캔버스 위) 붙어 있었고, 창이 Puck이 다시 그리는 도구 컴포넌트 안에 살고 있었어요.
> 결과: 창을 도구 밖의 따로 된 React 뿌리에 그리고 한 번에 하나만 열게 하자 E2E 시험 2개가 통과했어요(로컬 Chromium).

## 단추 하나에 실패 메시지가 세 번 바뀌었어요

에디터는 Puck 0.24.2의 글 칸(richtext)을 쓰고, 그 안은 Tiptap 3.35.2예요. Puck은 서식 도구를 두 곳에 그려요. 오른쪽 속성 패널의 도구(`renderMenu`)와 캔버스에서 글을 고르면 뜨는 작은 도구(`renderInlineMenu`)예요. 링크 단추는 두 곳에 똑같이 넣었어요.

첫 실패는 "단추를 못 찾음"이었어요. 캔버스 위 도구는 캔버스 iframe 안에 있는데 시험이 바깥 문서에서 찾고 있었어요. 이건 시험 쪽 잘못이라 iframe 안에서 찾게 고쳤어요.

두 번째 실패부터가 진짜였어요. Ctrl+K로 링크를 다시 열자 Playwright가 이렇게 멈췄어요.

```text
Error: strict mode violation: getByRole('dialog', { name: '링크 고치기' }) resolved to 2 elements
```

세 번째는 창을 하나로 줄인 뒤였어요. 주소를 고르고 "넣기"를 누르는데, 단추를 찾았다가 놓치기를 되풀이하다 시간이 다 됐어요.

```text
- element is visible, enabled and stable
- scrolling into view if needed
- element was detached from the DOM, retrying
Test timeout of 60000ms exceeded.
```

사람이 쓰다 겪은 일은 아니고, 기능을 만드는 중 시험에서 본 증상이에요. 하지만 단추가 계속 다시 만들어지는 창이라면 사람도 누르다가 놓칠 수 있었어요.

## 같은 편집기에 귀가 두 개 붙어 있었어요

창이 두 개 뜬 이유는 처음 코드를 다시 보니 바로 보였어요. 링크 단추 컴포넌트는 Ctrl+K를 받으려고 편집기 DOM(`editor.view.dom`)에 키 듣기를 붙여요. 서식 도구가 두 벌이니 같은 요소에 듣기도 두 개 붙어요.

아래 그림처럼 키 한 번이 두 듣기에 모두 닿아요.

```mermaid
flowchart LR
  K[Ctrl+K 한 번] --> D[편집기 DOM]
  D --> A[패널 도구의 링크 단추 듣기]
  D --> B[캔버스 도구의 링크 단추 듣기]
  A --> W1[창 1]
  B --> W2[창 2]
```

처음 코드에는 `event.stopPropagation()`이 있었어요. 하지만 이건 부모 요소로 올라가는 것만 막아요. 같은 요소에 붙은 다른 듣기는 그대로 불려요.

단추가 떨어져 나간 이유는 한 번에 보이지 않았어요. 그래서 창을 연 직후 0.5초 동안 DOM에서 지워지는 노드 중 단추를 품은 것을 세는 시험을 짰어요. 결과는 3이었어요. 창을 연 것만으로 단추가 든 노드가 세 번 지워졌어요.

처음 코드는 창의 열림 상태를 링크 단추 컴포넌트 안에 두고, 창은 `createPortal`로 `document.body`에 그렸어요. 포털은 화면 위치만 바깥이고 React 안에서는 여전히 도구의 자식이에요. 도구가 다시 그려지거나 내려가면 창도 함께 다시 만들어지거나 사라져요.

창을 `showModal()`로 열면 초점이 편집기에서 창으로 옮겨가요. 이 무렵 Puck이 서식 도구를 다시 그리는 것까지는 지워진 노드 수로 확인했어요. Puck 안쪽에서 어느 줄이 다시 그리는지는 끝까지 찾지 않았어요.

## 창을 도구 밖으로 빼고, 먼저 받은 쪽만 열게 했어요

고친 방향은 두 가지예요. 창을 도구 컴포넌트에서 떼어 따로 된 React 뿌리에 그리고, Ctrl+K는 먼저 받은 듣기만 처리하게 했어요. 아래는 실제 코드를 줄인 것이에요.

```diff
-  const [open, setOpen] = useState(false);
-  if (event.ctrlKey && event.code === "KeyK") {
-    event.preventDefault();
-    event.stopPropagation();
-    setOpen(true);
-  }
-  {open && createPortal(<LinkDialog editor={editor} close={() => setOpen(false)} />, document.body)}
+  if (!event.ctrlKey || event.code !== "KeyK" || event.defaultPrevented) return;
+  event.preventDefault(); // 두 번째 듣기는 여기서 멈춘다
+  openDialog(editor, menu);
+
+function openDialog(editor, menu) {
+  if (document.querySelector(".text-link-dialog")) return; // 한 번에 하나만
+  const host = document.body.appendChild(document.createElement("div"));
+  const root = createRoot(host);
+  root.render(<LinkDialog editor={editor} menu={menu} close={() => setTimeout(() => { root.unmount(); host.remove(); })} />);
+}
```

`defaultPrevented`를 쓰면 두 듣기가 서로를 몰라도 돼요. 먼저 불린 쪽이 `preventDefault()`를 하면 나중 쪽은 그 표시를 보고 물러나요. `stopImmediatePropagation()`으로도 두 번째 듣기를 막을 수 있지만, 그러면 같은 요소에 붙은 다른 듣기까지 모두 멈춰요.

따로 된 뿌리에는 대가가 있었어요. 새 뿌리는 에디터의 React 컨텍스트 밖이라 사이트 메뉴 목록을 읽지 못해요. 그래서 메뉴는 단추 컴포넌트가 읽어 창에 값으로 넘겨요.

작은 덤도 있었어요. 단추 이름을 처음엔 "링크 (Ctrl+K)"로 지었는데, 편집 화면에 영어 문구가 보이는지 검사하는 기존 시험이 이걸 잡았어요. 이름은 "링크"로 두고 단축키는 도움말 단축키 표로 옮겼어요.

## 시험 두 개가 지키는 것

새 시험은 두 개예요. 첫째는 글을 고르고 단추로 바깥 주소를 건 뒤, 편집 중에 링크를 눌러도 새 창이 열리지 않는지, Ctrl+K로 다시 열면 "링크 고치기"로 뜨고 빼기가 되는지, 내 페이지 링크가 메뉴 번호 주소로 저장되는지 봐요. 둘째는 고른 글이 없으면 단추가 꺼지고 Ctrl+K로도 창이 뜨지 않는지 봐요.

| 확인 | 결과 |
| --- | --- |
| 링크 시험 2개 | 통과 |
| 함께 돌린 관련 E2E | 39개 통과 |
| push 전 전체 E2E | 링크와 무관한 픽셀 비교 2개만 실패, 고친 뒤 다시 통과 |

모두 로컬 Chromium에서 돌린 결과예요. Firefox와 Safari에서는 돌려 보지 않았어요.

남은 것도 있어요. 링크 창에 틀린 주소를 치는 도중 "넣기"를 누르면 오류 표시는 보이지만 마지막으로 맞았던 주소가 들어가요. 코드에 알려진 한계로 적어 두었어요. 그리고 글 안의 메뉴 번호 주소를 방문 때 실제 주소로 바꾸는 일은 서버가 해야 해서, 서버 담당에게 넘길 목록에 적었어요.
