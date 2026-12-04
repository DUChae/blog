---
title: "드래그 핸들이 본문에 저장됐어요: 편집 UI와 콘텐츠를 분리하는 규칙"
description: "에디터에 얹은 편집 UI가 저장되는 HTML에 섞이면 사용자는 자기 글을 열었을 때 정체불명의 태그를 보게 돼요. 핸들·링크·아이콘을 같은 원칙으로 고친 과정과, 편집기 클래스가 빌더의 다른 화면까지 새지 않게 스코프 규칙을 정한 이유예요."
date: 2026-09-22
tags: ["Summernote", "JavaScript", "DOM", "레거시", "ContentEditable"]
category: "프론트엔드"
series: "웹빌더 에디터 고도화기"
seriesOrder: 2
source: obsidian
---

편집기 위에 편집 UI를 얹는다는 건, 그 UI를 사용자의 글이 들어 있는 같은 DOM 안에서 그린다는 뜻이에요. 화면에서는 잘 보이지만 저장 순간에 조용히 문제가 돼요. 사용자가 다음에 글을 열면 자기 글이 아니라 우리가 만든 태그를 보게 되니까요.

이 편에서는 저장되는 HTML을 기준으로 세 가지 문제를 다뤄요. 셋 다 원인이 달랐지만 원칙은 하나였어요. **편집 UI는 콘텐츠가 아니고, 저장 사본에서만 걷어낸다.**

마지막에는 같은 경계를 반대 방향으로 넓혀요. 우리 UI가 글 안으로 새는 문제를 막고 나면, 우리 스타일이 편집기 밖 페이지로 새는 문제가 남아요.

> **요약**
> 원칙: 편집 UI는 원본 DOM에 두더라도 저장용 복사본에는 남기지 않아요.
> 사고 1·2: 드래그 핸들이 본문에 저장됐고, 카드에 링크를 걸면 레이아웃이 깨졌어요.
> 사고 3: 아이콘을 바꾸면 태그 기반 CSS가 사라져 가운데 정렬이 풀렸어요.
> 사고 4: 편집기 안쪽을 생각하고 쓴 클래스 규칙이 편집기 밖 빌더 화면까지 걸렸어요.
> 확인: 저장·재편집·반복 저장 검사 13개와 오버레이 회귀 검사 14개를 통과했어요.

## 사고 1. 핸들이 글로 저장됐어요

드래그 핸들을 대상 요소의 자식으로 넣었어요. 화면에서는 요소 위에 떠 있는 것처럼 보였지만, 실제로는 그 요소 안에 있었어요. 숨길 때 CSS로 감추기만 하고 DOM에서 지우지 않았으니, 저장할 때 본문 HTML에 핸들 태그가 그대로 들어갔어요.

사용자 입장에서는 자기 문단 안에 정체불명의 태그가 생긴 것이고, 다시 편집하면 핸들이 두 개로 늘어나요. 눈에 잘 띄지 않아서 한동안 발견되지 않았어요.

고친 방법은 두 단계예요. 먼저 핸들을 처음부터 `body` 직속에 두고 화면 좌표만 갱신했어요. 대상 요소의 자식이 아니니 저장될 일이 없어요.

```javascript
// 핸들은 문서 최상단에 한 번만 만들고, 좌표만 따라가게 해요
const handles = createHandles();
document.body.appendChild(handles.root);   // 편집 영역 바깥

function follow(target) {
  const box = target.getBoundingClientRect();
  handles.root.style.transform =
    `translate3d(${box.left + box.width - 12}px, ${box.top - 12}px, 0)`;  // fixed 기준
}
```

두 번째는 저장할 때 원본이 아니라 복사본을 만들어 그 안에서만 정리하는 것이에요. 우리가 만든 것만 지워요. 편집 UI 요소, 미리보기용 표식, 그리고 아무도 참조하지 않는 우리가 생성한 CSS예요. 사용자가 원래 넣은 태그와 스타일은 손대지 않아요.

```javascript
const MARKER = /^(ve-|data-ve-)/;          // 우리가 만든 클래스·속성 접두어

function toSavableHtml(editor) {
  const copy = editor.cloneNode(true);       // 원본 DOM은 그대로 둬요
  copy.querySelectorAll('[data-ve-ui]').forEach((node) => node.remove());
  copy.querySelectorAll('*').forEach((node) => {
    [...node.attributes].forEach((attr) => {
      if (MARKER.test(attr.name) || MARKER.test(attr.value)) node.removeAttribute(attr.name);
    });
  });
  dropOrphanStyles(copy);                    // 참조가 사라진 생성 CSS만 제거해요
  return copy.innerHTML;
}
```

복사본을 쓰는 이유는 실행 취소예요. 원본 DOM을 그대로 두니, 저장을 눌러도 실행 취소 기록이 깨지지 않아요. 저장용 복사본은 그 순간에만 존재하고 버려져요.

이 규칙은 우리가 만든 것을 전부 알고 있어야 동작해요. 나중에 기능을 추가하면서 표식을 하나 빠뜨리면 같은 사고가 다시 나요. 그래서 기능을 지울 때도 버튼, 이벤트, 전용 함수, CSS, 검사를 같이 지웠어요. 남은 코드가 다음 사람의 판단을 흐리게 하니까요.

## 사고 2. 카드에 링크를 걸면 레이아웃이 깨졌어요

카드 전체를 선택하고 링크를 걸면 카드가 세로로 늘어서고 버튼 모양이 사라졌어요. 원인이 두 개 겹쳤어요.

- 요소 사이의 공백까지 빈 `<a>`로 감싸서, flex와 grid 레이아웃에 빈 칸이 생겼어요.
- 바로 옆에 있던 기존 `<a class="btn">`과 하나로 합쳐지면서 class와 style을 덮어썼어요.

근본 원인은 에디터의 기본 링크 처리가 선택 영역을 **요소 단위**로 다룬 것이었어요. 카드 안의 글자 일부만 골라도 카드 전체가 대상이 됐고, `range.nodes()`가 요소 단위 선택에서 안쪽 글자를 건너뛰었어요.

그래서 링크는 글자 단위로 직접 만들었어요.

```javascript
function wrapSelectionText(range, href) {
  const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) {
    if (range.intersectsNode(walker.currentNode)) texts.push(walker.currentNode);
  }
  return texts.map((node) => {
    if (!node.nodeValue.trim()) return null;        // 공백은 감싸지 않아요
    if (node.parentElement.closest('a[href]')) {    // 이미 링크면 주소만 바꿔요
      node.parentElement.setAttribute('href', href);
      return node.parentElement;
    }
    const link = document.createElement('a');
    link.href = href;
    node.parentNode.replaceChild(link, node);
    link.appendChild(node);                          // 글자는 그대로 옮겨요
    return link;
  }).filter(Boolean);
}
```

예외도 정했어요.

| 경우 | 처리 |
| --- | --- |
| 선택 안의 글자 | Range와 TreeWalker로 글자 노드만 감싸요(공백 제외) |
| 이미 링크인 부분 | 새로 감싸지 않고 주소만 바꿔요 |
| `<button>` | `display: contents` 링크로 바깥에서 감싸 버튼 구조를 유지해요 |
| 이어지는 글자 | 끊지 않고 하나의 링크로 합쳐요 |
| 새 링크의 색 | `color: inherit`으로 원래 글자색을 유지하고, 마우스를 올릴 때만 밑줄을 그어요 |

마지막 항목은 디자인 요구였어요. 링크를 걸었다고 글자색이 파랗게 바뀌면, 사이트 주인이 정해 둔 디자인이 깨져 보이니까요.

## 사고 3. 아이콘만 바꿨는데 정렬이 풀렸어요

아이콘을 교체하면 `<i>` 요소를 새 SVG로 바꾸는 게 자연스러워 보여요. 그런데 바꾸고 나면 가운데 정렬이 풀렸어요.

원인은 사이트 CSS가 클래스가 아니라 태그를 기준으로 스타일을 주고 있었던 것이에요. `.feature i { display: block; text-align: center }` 같은 규칙은 `<i>` 태그에만 걸려요. 태그를 SVG로 바꾸면 그 규칙이 사라지고, 교체하면서 사이트 클래스까지 지우면 정렬 근거가 둘 다 없어져요.

그래서 요소는 그대로 두고 안쪽 표현만 바꿨어요. 글리프 클래스가 붙어 있으면 그 클래스만 계산 스타일에서 찾아 제거하고, 안쪽에 1em, `currentColor` 크기의 SVG를 넣었어요.

```javascript
function swapIcon(el, svgText) {
  const glyph = [...el.classList].find(
    (name) => getComputedStyle(el, `::before`).content !== 'none' && /^(bi|fa|glyphicon)/.test(name)
  );
  if (glyph) el.classList.remove(glyph);     // 글리프 클래스만 떼고 사이트 클래스는 남겨요
  el.innerHTML = `<svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor">${safeParts(svgText)}</svg>`;
}
```

크기와 색은 사이트가 정한 값을 그대로 물려받아요. `<i>` 태그도 남으니 태그 기반 CSS가 계속 걸려요.

받은 SVG는 그대로 넣지 않아요. `script`, `foreignObject`, `on*` 이벤트 속성, `javascript:` 값이 있으면 거부해요. 아이콘 목록은 공개 아이콘 세트에서 검색해서 인라인 SVG로 바꿔 넣어요.

## 사고 4. 우리 클래스가 편집기 밖 페이지까지 걸렸어요

편집기는 빈 페이지에서 뜨지 않아요. 웹빌더의 작업 화면 위에 얹혀요. 같은 문서에 왼쪽 메뉴, 상단 바, 다른 설정 패널이 있고, 사이트마다 다른 전역 CSS도 있어요. 우리 스타일시트도 그 문서 전체에 로드돼요.

CSS는 선택자가 맞으면 어디에 있든 걸려요. 편집기 안쪽을 생각하고 쓴 `.btn`, `.form-control`, `input` 같은 규칙이 편집기 밖 빌더의 버튼과 입력칸에도 걸렸어요. 반대로 사이트의 전역 규칙이 우리 패널 안까지 들어왔어요. 저장본은 깨끗한데, 편집하는 동안 화면끼리 서로의 모양을 밀어내는 상태였어요.

접두어를 붙이는 것만으로는 부족했어요. 우리 클래스에 접두어를 붙여도, 선택자에 남의 클래스를 쓰면 그대로 새요. 그래서 규칙을 코드 수준에서 정했어요.

| 규칙 | 이유 |
| --- | --- |
| 편집기 규칙은 편집기 루트 하나에서 시작해요 | 같은 문서의 다른 요소가 선택자에 들어오지 않아요 |
| 우리가 만든 클래스·속성·변수는 모두 접두어를 써요(`ve-`, `data-ve-`, `--ve-*`) | 이름이 겹치지 않고, 지울 때 기준도 하나예요 |
| 남의 클래스·태그 선택자는 우리 루트 안에서만 써요 | Bootstrap 같은 공용 클래스를 전역으로 덮지 않아요 |
| 떠 있는 패널·모달·알림도 우리 접두어 클래스를 가져요 | `body`에 붙는 UI도 같은 규칙을 따라요 |
| 다크 모드는 우리 속성으로만 켜요(`html[data-ve-theme="dark"]`) | 사이트에 다크 클래스가 있어도 우리 UI만 바뀌어요 |

```css
:root {                     /* 값은 우리 이름으로만 정의해요 */
  --ve-p600: #3182f6;
  --ve-border: #e5e8eb;
}

/* 편집기 루트에서 시작하고, 툴바는 직계 자식으로 한정해요 */
.note-editor.ve-editor > .note-toolbar { border-bottom: 1px solid var(--ve-border); }
.note-editor.ve-editor .ve-panel { border-radius: 12px; }

/* 모달 안의 공용 클래스도 우리 루트 안에서만 바꿔요 */
.ve-modal .btn-default { background: var(--ve-g100); }

/* 이렇게 쓰지 않아요. 빌더의 다른 버튼까지 바뀌어요 */
.btn { border-radius: 12px; }
```

편집기 루트는 Summernote가 이미 쓰는 `.note-editor`에 우리 클래스를 하나 더 붙여 만들어요. 같은 페이지에 다른 방식으로 초기화된 에디터가 있어도 우리 규칙은 그쪽에 걸리지 않아요. 툴바처럼 자식 구조가 정해진 곳은 `>`로 한 단계만 잡아, 본문 안의 비슷한 요소까지 내려가지 않게 했어요.

방문자 화면도 같은 원칙이에요. 사이트를 고치는 보정 스타일은 `body`에 우리 클래스를 붙인 페이지에서만 적용되고, 모든 선택자가 그 클래스 아래에서 시작해요. 우리가 만든 링크도 전용 클래스 하나로만 꾸며요(`a.ve-link`). 편집기 스타일은 방문자에게 아예 보내지 않아요.

## 같은 원칙을 링크와 이미지에도 적용했어요

네 사고를 지나고 나니 규칙이 하나로 정리됐어요.

| 대상 | 저장하는 것 | 저장하지 않는 것 |
| --- | --- | --- |
| 요소 배치 | 사용자가 정한 순서, 여백, 정렬 | 드래그 핸들, 오버레이, 태그 라벨 |
| 링크 | 주소와 감싼 글자 범위 | 선택 표시, 빈 `<a>`, 임시 클래스 |
| 아이콘 | 인라인 SVG와 크기·색 상속 | 편집용 글리프 클래스, 원본 `<i>` |
| 이미지 | 업로드된 URL | 크롭 미리보기, 압축 전 임시 데이터 |
| CSS | 참조되는 편집 규칙 | 아무도 참조하지 않는 생성 CSS, 편집기 밖에 걸리는 전역 선택자 |

표의 앞 네 줄(요소 배치·링크·아이콘·이미지)은 검사로 옮겼어요. 저장하고, 다시 편집하고, 또 저장하는 흐름을 반복해서 본문에 우리 UI가 남지 않는지 확인했어요(13개 검사). 오버레이가 기존 블록 편집 상태와 부딪히지 않는지도 따로 확인했어요(14개 검사).

검사는 "저장본에 `ve-`로 시작하는 클래스가 0개", "두 번 저장해도 핸들 수가 늘지 않음"처럼 문자열과 개수로 고정했어요. 눈으로 보는 확인은 화면이 잘 나오는지만 알려 주고, 조용히 새는 것은 알려 주지 않아요.

## 남은 것

정리 규칙은 "우리가 만든 것"을 알아야 동작해요. 그래서 접두어를 한 곳에 모으고, 새 UI를 만들 때 그 접두어를 반드시 쓰게 했어요. 검사가 잡는 것은 우리가 예상한 표식뿐이라, 표식 없이 만든 요소가 있으면 여전히 빠져나가요.

스코프도 같은 성질이에요. 저장본 검사는 글 안에 우리 클래스가 남았는지만 봐요. 편집기 밖 화면의 스타일이 바뀌는 문제는 저장본에 흔적을 남기지 않아요. 그래서 이쪽은 검사가 아니라 스타일을 쓰는 규칙으로 지켜요. 새 패널을 만들 때 루트 밖 선택자를 하나 쓰면 다시 샐 수 있어요.

다음 편은 PC와 모바일 편집 값을 어디에 저장할지, 즉 저장 형식 이야기예요. 같은 실수를 iframe HTML로 되풀이할 뻔한 지점이었어요.
