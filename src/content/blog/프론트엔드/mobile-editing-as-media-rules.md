---
title: "모바일 화면 편집을 iframe HTML이 아니라 미디어 규칙으로 저장한 이유"
description: "모바일 미리보기에서 바꾼 값을 iframe 안의 HTML로 저장하면 PC 화면과 사이트의 기존 CSS가 함께 망가져요. 화면 폭 조건만 가진 CSS로 저장하고, 각 요소에 변경 기록을 붙여 개별 복원이 되게 만든 방식과, CSS로 표현할 수 없는 편집을 제한한 기준이에요."
date: 2026-09-22
tags: ["Summernote", "CSS", "반응형", "미디어쿼리", "에디터"]
category: "프론트엔드"
series: "웹빌더 에디터 고도화기"
seriesOrder: 3
source: obsidian
---

모바일 화면 편집 기능을 만들 때 가장 고민한 것은 기능이 아니라 저장 형식이었어요. 모바일 미리보기에서 요소를 숨기고 순서를 바꾸고 이미지를 다듬은 다음, 그 결과를 어디에 담을 것인가요.

가장 쉬운 방법은 iframe 안의 HTML을 통째로 저장하는 것이에요. 하지만 그러면 같은 콘텐츠가 두 벌이 되고, PC 화면과 모바일 화면이 서로 다른 글을 가리키게 돼요. 사이트 주인이 PC에서 글을 고치면 모바일 쪽은 옛 내용으로 남아요.

그래서 **편집 결과를 화면 폭 조건을 가진 CSS 규칙으로만 저장**했어요. 콘텐츠는 하나로 두고, 화면 폭에 따라 보이는 방식만 달라지게요.

> **요약**
> 문제: 모바일 편집 결과를 iframe HTML로 저장하면 콘텐츠가 두 벌이 되고 기존 사이트 CSS를 덮어써요.
> 결정: PC는 `min-width: 769px`, 모바일은 본문 안의 `@media (max-width: 768px)` 규칙으로만 저장해요.
> 결과: 콘텐츠는 한 벌, 편집 규칙은 항목별로 되돌릴 수 있어요. 대신 CSS로 표현할 수 없는 편집은 제한했어요.

## 미리보기는 iframe, 저장은 CSS

모바일 모드는 320~768px iframe에서 화면 폭을 프리셋, 숫자 입력, 양옆 핸들로 조절해요. 기본값은 375px이에요. iframe을 쓰는 이유는 사이트의 미디어 쿼리가 실제 폭에 반응하게 하려는 것이에요. 화면 폭만 줄여 놓고 CSS는 PC 값을 쓰면, 사용자가 실제 폰에서 보는 화면과 미리보기가 달라져요.

편집 결과는 두 곳에 나뉘어 저장돼요.

| 화면 | 저장 위치 | 적용 조건 |
| --- | --- | --- |
| 데스크톱 | 본문 스타일의 기본 규칙 | `min-width: 769px` |
| 모바일 | 본문 안의 별도 `<style>` 요소 | `@media (max-width: 768px)` |

두 값이 같은 규칙에 섞이지 않으니, PC에서 여백을 바꿔도 모바일 값이 따라 바뀌지 않아요. 사이트가 원래 쓰던 CSS도 건드리지 않아요. 우리가 만드는 규칙은 우리가 만든 선택자에만 걸려요.

저장되는 모양은 이래요. 선택자는 요소에 붙인 식별자 하나이고, 바꾼 속성만 들어가요.

```css
/* 본문 HTML 안에 들어가는 편집 결과 (요소 하나, 두 화면) */
[data-ve-el="e12"] { padding: 32px 24px; }
[data-ve-el="e12"] img { object-fit: cover; object-position: 50% 30%; }

@media (max-width: 768px) {
  [data-ve-el="e12"] { padding: 16px; }
  [data-ve-el="e31"] { display: none; }        /* 모바일에서 숨김 */
  [data-ve-el="e44"] { order: -1; }            /* 같은 부모 안에서 순서 */
}
```

생성은 문자열을 이어 붙이지 않고, 요소별 변경 기록에서 다시 만들어요. 그래야 같은 요소를 여러 번 고쳐도 규칙이 쌓이지 않고 마지막 값만 남아요.

```javascript
const RULES = new Map();   // key: `${elId}|${scope}` -> { elId, scope, props }

function renderMobileStyle(root) {
  const rows = [...RULES.values()]
    .filter((rule) => rule.scope === 'mobile')
    .map(({ elId, props }) =>
      `[data-ve-el="${elId}"] { ${Object.entries(props).map(([k, v]) => `${k}: ${v}`).join('; ')} }`);

  let style = root.querySelector('style[data-ve-mobile]');
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('data-ve-mobile', '');
    root.appendChild(style);
  }
  style.textContent = rows.length ? `@media (max-width: 768px) {\n${rows.join('\n')}\n}` : '';
}
```

이 `<style>` 요소는 저장본에 남아야 편집 결과가 적용돼요. 앞 편에서 정한 "우리 것은 지운다" 규칙의 예외인 셈이라, 남기는 목록에 이 요소와 요소 식별자 속성을 명시적으로 넣었어요. 지우는 것은 핸들, 미리보기 클래스, 참조가 사라진 생성 CSS뿐이에요.

## 무엇을 편집할 수 있게 했나

모바일 모드에서 할 수 있는 일은 이렇게 정했어요.

- 보이는 요소 숨기기, 숨긴 요소 다시 보이게 하기
- 같은 부모 안에서 표시 순서 바꾸기
- 이미지 맞춤 방식 바꾸기(비율 유지, 채우기, 초점 위치)
- 글자 크기를 1px 단위로 키우고 줄이기
- 항목별로 변경 표시를 남기고, 개별로 되돌리기

글자 크기는 연속 클릭을 한 번의 실행 취소로 묶었어요. 1초 안에 여러 번 누르면 크기는 계속 바뀌지만, 실행 취소 한 번에 원래 크기로 돌아가요. 1px씩 바꾸는 기능에서 클릭마다 실행 취소 단계가 쌓이면, 사용자는 실행 취소를 수십 번 눌러야 하니까요.

개별 복원은 변경 기록이 기준이에요. 화면에서 "이 요소는 모바일에서 숨김"을 표시할 수 있는 것도 기록이 남아 있기 때문이에요.

```javascript
function revert(elId, scope) {
  for (const [key, rule] of RULES) {
    if (rule.elId === elId && rule.scope === scope) RULES.delete(key);
  }
  renderMobileStyle(editorRoot);   // 규칙을 지우고 미디어 블록을 다시 그려요
}
```

## 표현할 수 없는 편집은 제한했어요

순서 변경은 CSS `order`와 flex 방향으로 표현해요. 이 방법은 같은 부모 안의 형제끼리만 동작해요. 그래서 다음 경우는 제한했어요.

| 구조 | 제한 이유 |
| --- | --- |
| 표(`tr`, `td`) | `order`가 적용되지 않고, 행과 열을 바꾸면 표 의미가 깨져요 |
| 혼합 텍스트와 요소 | 글자 사이에 끼어 있는 요소는 순서 개념이 없어요 |
| 절대 배치된 요소 | 위치가 좌표로 고정되어 순서와 무관해요 |
| 다른 부모로 이동 | 미디어 규칙만으로는 DOM을 옮길 수 없어요 |

제한은 코드에서 먼저 막고, 화면에서 이유를 보여 줘요.

```javascript
function canReorder(el) {
  const parent = el.parentElement;
  if (parent.closest('table, tr, td')) return 'NO_TABLE';
  if (getComputedStyle(el).position === 'absolute' || getComputedStyle(el).position === 'fixed') return 'NO_ABSOLUTE';
  if (getComputedStyle(parent).display === 'inline') return 'NO_INLINE_PARENT';
  return 'OK';
}
```

제한한다는 것은 기능이 없다는 뜻이 아니라, 눌렀을 때 왜 안 되는지 보여 준다는 뜻이에요. 사용자가 시도하고 아무 반응이 없으면 기능이 고장 난 줄 알아요. 그래서 해당 항목은 비활성으로 표시하고 이유를 짧게 적었어요.

## 트레이드오프

미디어 규칙 방식은 콘텐츠를 하나로 유지하고 기존 CSS와 충돌하지 않는 대신, 표현할 수 있는 편집의 범위가 좁아요. 구조를 바꾸는 편집(다른 부모로 옮기기, 표 재구성)은 아예 다룰 수 없어요.

그래도 이 선택이 맞았던 이유는 실패했을 때의 결과가 작기 때문이에요. CSS로 표현할 수 없는 편집은 "안 됨"으로 끝나지만, 콘텐츠를 두 벌로 저장하는 방식은 실패가 조용히 쌓여요. 사이트 주인이 PC에서 글을 고친 뒤 모바일 화면이 옛 내용인 것을, 한참 뒤에 알게 되는 식이에요.

한 가지 더 포기한 것이 있어요. 모바일 iframe 안에서 스크립트가 실행되는지 여부를 확인하지 못했어요. 기기 브라우저 확인을 할 수 없는 기간이 있어서, 그 부분은 대역 검사로만 확인했고 "확인 필요"로 남겼어요.

다음 편은 이미지와 임시저장이에요. 이미지를 Base64로 넣었더니 HTML과 DB가 함께 무거워진 이야기부터 시작해요.
