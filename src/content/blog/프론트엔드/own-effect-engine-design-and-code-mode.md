---
title: "AOS를 붙이지 않고 효과 엔진을 만들었어요: 남의 사이트 transform을 덮어쓰지 않는 방법"
description: "스크롤 등장 효과는 라이브러리를 붙이면 5분이지만, 그 라이브러리는 요소의 transform을 덮어써 사이트 애니메이션과 충돌해요. CSS 개별 속성과 IntersectionObserver로 만든 자체 엔진, AOS 속성 변환, 색·모서리·이미지 설정 패널, CodeMirror·Prettier 코드 모드에서 공백·커서·실행 취소를 지키는…"
date: 2026-09-30
tags: ["Summernote", "CSS", "IntersectionObserver", "CodeMirror", "Prettier"]
category: "프론트엔드"
series: "웹빌더 에디터 고도화기"
seriesOrder: 6
source: obsidian
---

스크롤하면 콘텐츠가 떠오르는 효과는 라이브러리를 붙이면 5분이면 끝나요. 이 제품에서는 그 5분을 쓰지 않았어요. 이유는 하나예요. **그 라이브러리가 남의 사이트 움직임을 덮어쓰기 때문**이에요.

> **요약**
> 문제: AOS는 등장 효과에 `transform`을 써요. 사이트가 이미 `transform`을 다른 목적에 쓰고 있으면 둘 중 하나만 남아요.
> 결정: CSS 개별 속성(`translate`·`scale`·`rotate`)과 `IntersectionObserver`로 직접 만들고, 기존 `data-aos-*` 코드는 우리 효과로 변환했어요.
> 결과: 등장 14종·마우스 올림 8종·강조 6종, 한 번만 재생, 동작 줄이기 존중. 스크립트가 실패하면 콘텐츠는 그냥 보여요.
> 함께: 색·모서리·이미지 설정 패널과 CodeMirror·Prettier 코드 모드까지, 편집자가 쓰는 도구 세 개를 정리했어요.

## 라이브러리를 붙이지 못한 이유

프로젝트에는 예제 블록 파일이 하나 함께 들어와 있었어요. 그 안에는 AOS 2.3.1의 CSS와 JS, 그리고 `AOS.init()`이 들어 있었어요. 같은 블록의 버튼은 마우스를 따라가도록 자기 `transform`을 직접 계산해서 넣고 있었고요.

문제는 두 코드가 같은 속성을 쓴다는 것이에요. AOS의 등장 효과는 `transform: translate3d(...)`로 시작해요. 사이트가 같은 요소의 `transform`을 hover 확대나 마우스 추적에 쓰고 있으면, 마지막에 쓴 쪽만 남아요.

결과는 어느 쪽이 이겨도 조용히 틀려요.

- 우리 효과가 이기면 사이트의 움직임이 죽어요.
- 사이트가 이기면 효과가 안 보여요.
- 순서에 따라 프레임마다 흔들려요.

편집기는 남의 CSS를 이기려고 들어온 코드가 아니에요. 그 사이트의 움직임을 유지하는 게 먼저였어요. 게다가 AOS는 마지막 정식 배포가 2018년이었던 라이브러리였어요.

그래서 효과를 직접 만들고, 딱 한 가지 규칙을 정했어요. **`transform`은 쓰지 않는다.** 이동은 `translate`, 크기는 `scale`, 회전은 `rotate`로만 해요. 이 세 속성은 `transform`과 별개로 합성되기 때문에, 사이트의 `transform`을 건드리지 않아요.

| 충돌 대상 | 라이브러리가 하던 일 | 우리가 한 일 |
| --- | --- | --- |
| 사이트의 `transform` (hover 확대) | 덮어써서 사이트 애니메이션이 죽어요 | 개별 속성만 써요 |
| 인라인 `transform` (JS 마우스 추적) | 프레임마다 서로 덮어써요 | 같은 이유로 피했어요 |
| 스크롤 위치에 따른 재생 | 스크롤 이벤트마다 계산해요 | `IntersectionObserver`로 한 번만 재생해요 |
| 이미 `data-aos`가 붙은 페이지 | AOS가 처리해요 | 같은 의미의 우리 효과로 변환해요 |

## 효과는 속성 다섯 개로 저장해요

편집기에서 고른 효과는 클래스가 아니라 속성으로 저장해요. 등장은 `data-ve-fx`, 마우스 올림은 `data-ve-fx-hover`, 강조는 `data-ve-fx-loop`이고, 속도와 지연이 각각 하나씩 붙어요.

미리보기용 클래스(`ve-fx-demo`, `ve-fx-in`, `ve-fx-hover`)는 저장 직전에 지워요. 이 규칙은 2편에서 정한 "우리가 만든 것은 저장본에서 걷어낸다"를 그대로 따른 거예요.

효과마다 키프레임을 따로 쓰지 않고, 이름만 변수에 연결했어요.

```css
/* 등장 효과 이름 → 키프레임 변수. 이동은 translate, 크기는 scale, 회전은 rotate만 써요. */
[data-ve-fx="rise"]     { --ve-fx-name: ve-fx-rise; }
[data-ve-fx="reveal"]   { --ve-fx-name: ve-fx-reveal; }
[data-ve-fx="zoom-in"]  { --ve-fx-name: ve-fx-zoom-in; }
[data-ve-fx="flip-up"]  { --ve-fx-name: ve-fx-flip-up; }

/* 속도와 지연도 변수예요. 조합마다 클래스를 만들지 않아요. */
[data-ve-fx-speed="fast"] { --ve-fx-dur: .45s; }
[data-ve-fx-speed="slow"] { --ve-fx-dur: 1.2s; }
[data-ve-fx-delay="400"]  { --ve-fx-delay: .4s; }

@keyframes ve-fx-rise  { from { opacity: 0; translate: 0 20px; } }
@keyframes ve-fx-reveal { from { clip-path: inset(100% 0 0 0); scale: 1.06; } }
@keyframes ve-fx-flip-up { from { opacity: 0; rotate: x 60deg; } }

/* 재생은 한 번. 감속 곡선과 기본 0.7초를 변수로 둬요. */
[data-ve-fx].ve-fx-in {
  animation: var(--ve-fx-name) var(--ve-fx-dur, .7s) cubic-bezier(.16, 1, .3, 1) var(--ve-fx-delay, 0s) both;
}
```

변수로 둔 이유는 조합이 많아서예요. 등장 효과 14종에 속도 3가지, 지연 5가지를 클래스로 만들면 210개의 규칙이 생겨요. 변수로 두면 14개와 3개와 5개만 있으면 돼요.

## 재생은 한 번, 실패하면 그냥 보이게

가장 조심한 부분은 "스크립트가 실패했을 때"예요. 효과 엔진은 콘텐츠를 숨겼다가 보여 주는 방식이라, 스크립트가 중간에 죽으면 콘텐츠가 영원히 안 보일 수 있어요.

그래서 숨기는 조건을 스크립트가 준비된 뒤로 미뤘어요. 스크립트가 정상으로 돌면 `<html>`에 `ve-fx` 클래스를 붙이고, 그때부터 CSS의 `html.ve-fx [data-ve-fx] { opacity: 0 }` 규칙이 살아나요. 스크립트가 없거나 실패하면 클래스가 붙지 않아서 콘텐츠는 처음부터 그대로 보여요.

```javascript
function initEffects() {
  adoptAos();                                  // data-aos 코드를 우리 효과로 바꿔요
  const nodes = [...document.querySelectorAll('[data-ve-fx]')]
    .filter((el) => !el.closest('.note-editable'));  // 편집 중인 본문에서는 효과를 꺼요

  // 관찰 기능이 없거나, 사용자가 동작 줄이기를 켰으면 아무것도 숨기지 않아요.
  if (!nodes.length || !('IntersectionObserver' in window)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  nodes.forEach((el) => { if (el.getAttribute('data-ve-fx') === 'words') splitWords(el); });
  document.documentElement.classList.add('ve-fx');   // 이 줄 뒤에야 콘텐츠가 숨겨져요

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('ve-fx-in');
      observer.unobserve(entry.target);              // 한 번만 재생해요
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

  nodes.forEach((el) => observer.observe(el));
}
```

`rootMargin`과 `threshold`는 화면 아래 8%를 잘라서, 요소가 화면 끝에 살짝 걸쳤을 때 시작하지 않게 한 거예요. 12% 이상 보일 때 시작해요.

차례로 등장은 DOM을 바꾸지 않았어요. 자식 순서를 `:nth-child`로 읽어 지연 변수만 넣고, 90ms 간격으로 떠오르게 했어요. 요소가 12개를 넘으면 12번째 값으로 고정해요.

단어 등장만 예외예요. 단어마다 다른 시점에 움직이려면 글자를 단어 단위로 나눠야 해서, 방문자 화면에서만 텍스트 노드를 `span`으로 나눠요. 저장되는 HTML은 바뀌지 않아요. 이건 타협이에요. DOM을 건드리지 않고는 단어별 지연을 만들 수 없었어요.

스크롤 연동 효과도 지원 브라우저에서만 켜요. `animation-timeline: view()`를 지원하면 스크롤한 만큼 진행하고, 지원하지 않으면 떠오르기로 대신해요. 브라우저가 못 하는 기능을 흉내 내려고 스크롤 이벤트를 매 프레임 계산하지 않았어요.

## AOS로 만든 페이지가 와도 그대로 보이게

이미 AOS로 사이트를 만든 사용자도 있어요. 그 사람에게 "효과를 다시 고르세요"라고 하면 안 되니까, `data-aos` 속성을 읽어서 같은 의미의 우리 효과로 바꿔요.

```javascript
// 실제 코드에는 27개의 AOS 이름이 들어 있어요. 여기엔 일부만 적었어요.
const AOS_MAP = {
  'fade-up': 'fade-up', 'fade-down': 'fade-down', 'fade-left': 'fade-right',
  'slide-up': 'fade-up', 'slide-down': 'fade-down', 'slide-left': 'fade-right',
  'zoom-in': 'zoom-in', 'zoom-out': 'zoom-out', 'flip-up': 'flip-up'
};

function adoptAos() {
  if (window.AOS) return;                     // 사이트가 이미 AOS를 쓰면 양보해요
  document.querySelectorAll('[data-aos]:not([data-ve-fx])').forEach((el) => {
    const fx = AOS_MAP[el.getAttribute('data-aos')];
    if (!fx || el.closest('.note-editable')) return;
    el.setAttribute('data-ve-fx', fx);
    const delay = parseInt(el.getAttribute('data-aos-delay'), 10);
    const duration = parseInt(el.getAttribute('data-aos-duration'), 10);
    if (delay > 0) el.style.setProperty('--ve-fx-delay', Math.min(delay, 3000) + 'ms');
    if (duration > 0) el.style.setProperty('--ve-fx-dur', Math.min(duration, 3000) + 'ms');
  });
}
```

두 가지를 일부러 했어요.

- **AOS가 이미 있으면 양보해요.** 두 엔진이 같은 요소를 두 번 움직이면 그게 제일 나빠요.
- **시간 값을 3초로 잘라요.** 사이트에서 넘어온 값이 10초면 사용자는 빈 화면을 10초 봐요.

변환은 27가지 AOS 이름에 대해서만 해요. AOS의 전체 효과 집합을 재현하지는 않아요. 없는 효과는 가장 가까운 움직임으로 맞췄어요.

## 색·모서리·이미지: 디자인 패널

효과 다음은 모양이에요. 요소 옆의 '설정'을 누르면 720px 패널이 열려요. 패널 위에는 "PC만 적용" 배지를 붙였어요. 모바일 값은 별도 미리보기의 설정 패널에서 다뤄요.

| 항목 | 조작 | 저장되는 값 |
| --- | --- | --- |
| 모서리 | 네 모서리를 함께 움직이는 슬라이더(1px 단위, 최대 100px 이상) | 변경한 값만 px로 저장해요. %나 서로 다른 모서리 값은 원래 CSS를 지켜요 |
| 정렬·너비 | 선택 목록 | PC 폭 규칙에만 넣어요 |
| 이미지 맞춤 | 표시 비율 6종, 채우기·전체 표시, 초점 9곳 | `aspect-ratio`·`object-fit`·`object-position` |
| 배경 이미지 맞춤 | 맞춤·초점 9곳·반복 4종 | `background-size`·`position`·`repeat` |
| 컨테이너 안의 요소 | 배치 방향(가로 줄바꿈/세로), 간격(px) | 컨테이너 규칙에만 넣어요 |
| 호버 고정 | 툴바의 스위치 | 저장하지 않아요. 편집하는 동안만 켜는 상태예요 |

여백 편집은 앞 편에서 지웠어요. 대신 컨테이너의 요소 간격(`gap`)과 모서리만 남겼어요. 값 하나를 바꾸면 주변 레이아웃이 같이 움직이는 여백 대신, 결과가 예측되는 두 값을 남긴 거예요.

모서리 슬라이더에서 한 가지를 더 했어요. 기존 값이 `%`이거나 모서리마다 다르면, 슬라이더를 만지기 전에는 원래 CSS를 그대로 둬요. 슬라이더를 원래 자리로 되돌렸을 때도 원래 값을 복원해요. 사용자가 정한 `border-radius: 50%`를 우리가 `24px`로 바꿔 버리면, 그건 편집이 아니라 덮어쓰기예요.

### 색은 기본 팔레트를 두고 '사용자 지정'만 바꿨어요

색은 Summernote의 기본 팔레트를 그대로 뒀어요. 바꾼 것은 '사용자 지정' 버튼 하나예요. 브라우저 기본 색상 창은 OS와 브라우저마다 모양이 다르고, 접근성 이름도 붙이기 어려워요.

그래서 그 버튼의 클릭만 가로채서 Coloris를 열어요. 중요한 것은 고른 색을 우리가 적용하지 않는다는 점이에요. Summernote의 원래 경로에 값을 넣어 주기만 해요.

```javascript
// Summernote의 클릭 처리보다 먼저 잡아야 해요. 그래서 capture 단계로 듣어요.
document.addEventListener('click', (e) => {
  const button = e.target.closest('.note-color-select[data-event="openPalette"]');
  if (!button || !openColorPicker(button)) return;
  e.preventDefault();
  e.stopPropagation();
}, true);

function openColorPicker(button) {
  const picker = button.closest('.note-dropdown-menu').querySelector('#' + button.dataset.value);
  if (!picker) return false;
  const context = $(button).closest('.note-editor').prev().data('summernote');
  context?.invoke('editor.saveRange');          // 선택 영역을 잃지 않게 먼저 저장해요

  colorField.dispatchEvent(new MouseEvent('click', { bubbles: true }));  // Coloris를 열어요
  colorTarget = { picker, context };
  return true;
}

// Coloris가 값을 확정하면 Summernote의 원래 적용 경로로 되돌려요.
colorField.addEventListener('change', () => {
  const target = colorTarget;
  colorTarget = null;
  if (!target || !/^#[0-9a-f]{6}$/i.test(colorField.value)) return;
  target.context?.invoke('editor.restoreRange');
  $(target.picker).val(colorField.value).trigger('change');   // 칩 갱신 + foreColor
});
```

이렇게 하면 실행 취소, 저장, 선택 영역 복원이 전부 Summernote가 하던 그대로 동작해요. 우리가 색을 적용하는 코드를 따로 만들면 그 세 가지를 우리가 다시 책임져야 해요.

같은 이유로 오버레이의 글자 크기 A−/A+도 Summernote의 명령을 써요. 여기에는 하나를 더했어요. 1px씩 바꾸는 버튼은 연타가 나와요. 클릭마다 실행 취소 단계가 쌓이면, 사용자는 12번 키운 글자를 되돌리려고 Ctrl+Z를 12번 눌러야 해요.

그래서 1초 안의 연속 클릭을 한 번의 변경으로 묶었어요. 첫 클릭에서만 변경 시작을 알리고, 마지막 클릭 뒤 1초가 지나면 한 단계로 확정해요. 그 사이에 다른 조작을 시작하면 기다리지 않고 바로 확정해요. 그러지 않으면 실행 취소 순서가 뒤집혀요.

### 이미지 교체에서 응답을 믿지 않은 이유

패널의 '이미지 교체'는 기존 업로드 주소를 그대로 써요. 문제는 그 응답이에요. 레거시 서버는 성공해도 PHP 경고를 응답에 섞어 보낼 수 있어요. 경고가 섞이면 응답 전체가 주소가 아니에요.

그래서 응답을 그대로 `src`에 넣지 않고 세 단계를 거쳐요.

- 응답에서 태그를 걷어내고 **마지막 줄만** 주소로 봐요.
- 그 주소로 `Image()`를 만들어 **실제로 열리는지** 확인해요. 15초 안에 열리면 통과하고, 서버가 느려 15초가 지나면 기다리지 않고 진행해요.
- 압축본이 실패하면 **원본으로 한 번만** 다시 올려요. 압축 품질보다 이미지가 들어가는 게 우선이에요.

업로드 요청에는 페이지가 이미 갖고 있는 사이트 ID를 함께 보내요. 같은 코드가 여러 고객 사이트에서 돌기 때문에, 이미지가 다른 사이트로 올라가면 그 사이트의 저장 공간과 권한 문제가 돼요.

## 코드 모드: 정리 버튼 하나에 필요한 것들

코드 모드는 CodeMirror 5를 붙였어요. 문법 색, 줄 번호, 현재 줄, 2칸 들여쓰기, 화면 줄바꿈, 확장 창, Tab·Shift+Tab 들여쓰기, Esc 닫기를 넣었어요. 선택한 요소의 코드로 이동하는 버튼도 있어요. 본문에서 요소를 고르고 코드 모드로 넘어가면 그 부분을 표시하고 커서를 옮겨요. 코드가 바뀌면 표시를 지워요. 위치가 어긋난 표시를 남기면 사용자를 잘못된 곳으로 보내니까요.

'코드 정리'는 Prettier 3를 써요. 처음에는 js-beautify로 시작했어요. 그런데 정리한 JS가 원래와 다르게 동작하는 경우가 있었어요. `return` 다음 줄에 객체 리터럴이 오면 자동 세미콜론 삽입 때문에 `return;`이 되고 객체는 버려져요. 포매터가 그 줄바꿈을 붙이면 `return {ok:true}`가 되고, 그때부터 객체를 반환해요. 실행해서 확인해 보니 반환값이 `undefined`에서 객체로 바뀌었어요. 옵션을 바꿔도 같았어요.

코드를 예쁘게 만드는 일이 코드의 의미를 바꾸면 안 되니까, 포매터를 Prettier로 교체했어요. 설정은 이렇게 정했어요.

- 2칸 들여쓰기, 100자 기준, 속성마다 줄바꿈
- `htmlWhitespaceSensitivity: 'css'` — 인라인 요소 사이의 공백을 CSS 표시 방식에 맞춰 해석해요. 문장 중간의 링크나 굵은 글씨를 태그마다 줄바꿈하면 문장 사이에 없던 공백이 생겨요. 이 설정이 그걸 막아요.
- `<pre>` 안의 공백은 그대로 둬요. 코드블록의 들여쓰기는 내용이에요.

```javascript
const result = await window.prettier.formatWithCursor(before, {
  parser: 'html',
  plugins: ['html', 'postcss', 'babel', 'estree'].map((name) => window.prettierPlugins[name]),
  tabWidth: 2, printWidth: 100, singleAttributePerLine: true,
  htmlWhitespaceSensitivity: 'css', embeddedLanguageFormatting: 'auto',
  cursorOffset: cm.indexFromPos(cm.getCursor())        // 커서 위치를 같이 넘겨요
});

// 정리하는 동안 사용자가 코드를 고쳤거나, 화면을 닫았으면 결과를 버려요.
if (disposed || cm !== activeEditor || cm.getValue() !== before) return;

cm.operation(() => {
  // 전체를 한 번에 바꿔야 실행 취소가 한 단계예요.
  cm.replaceRange(result.formatted, { line: 0, ch: 0 }, cm.posFromIndex(before.length), 've-format');
  cm.setCursor(cm.posFromIndex(result.cursorOffset));  // 정리 전 커서를 새 위치로 옮겨요
});
```

여기에 안전장치를 네 개 붙였어요.

| 상황 | 처리 |
| --- | --- |
| 정리 중 사용자가 코드를 고침 | 결과를 적용하지 않고 "다시 눌러 주세요"라고 알려요 |
| 이미 정리된 코드 | "이미 정리된 코드입니다"라고만 알려요 |
| 문법 오류 | 원문을 유지하고, 오류가 난 줄 번호를 알려요 |
| 정리 중 버튼을 또 누름 | 버튼을 비활성화하고 '정리 중…'으로 바꿔요 |

실행 취소를 한 단계로 만든 것은 `replaceRange`를 한 번만 부른 덕이에요. 줄마다 바꾸면 정리 한 번에 실행 취소가 수십 단계가 돼요. 커서도 `formatWithCursor`가 돌려주는 위치로 옮겨요. 정리 전 위치를 그대로 두면 커서가 엉뚱한 줄에 있어요.

검사는 코드 정리 9개, 코드 작업 공간 11개, 자산 로딩 6개, 플러그인 등록 2개를 통과했어요.

## 방문자에게는 엔진만 보내요

이 모든 것 중 방문자에게 가는 것은 효과 엔진과 반응형 보정뿐이에요. 편집기, 업로드, CodeMirror, Prettier, 크롭 도구는 사이트 주인에게만 로드해요. 편집기 파일이 방문자에게도 로드되면 편집 UI와 업로드 주소가 그대로 노출돼요.

효과 엔진이 방문자용 파일에 있는 것도 같은 이유예요. 효과는 방문자가 봐야 하니까 편집기 파일에 두면 안 되고, 편집기와 무관한 파일에 두고 방문자와 편집자 모두에게 보내요.

배포는 파일을 올리는 방식이라 캐시가 문제예요. 자산 주소에 파일 수정 시각을 `?v=`로 붙여서, 새로 올리면 브라우저가 예전 파일 대신 새 파일을 받게 했어요. 다른 사이트의 주소는 건드리지 않았어요.

저장할 때는 영상 래퍼의 `contenteditable`을 지워요. 편집 중에는 영상 안으로 커서가 들어가지 않게 잠그지만, 그 속성이 저장본에 남으면 방문자 화면에 편집 흔적이 남아요.

## 트레이드오프

- AOS의 전체 효과 집합을 재현하지 않아요. 27가지 이름만 우리 효과로 바꿔요. 없는 효과는 가까운 움직임으로 맞췄어요.
- 단어 등장은 방문자 화면의 DOM을 바꿔요. 저장 내용은 그대로지만, 텍스트를 복사하거나 다른 스크립트가 글자를 읽을 때 `span`이 끼어 보일 수 있어요.
- 스크롤 연동은 지원 브라우저에서만 부드러워요. 나머지는 떠오르기로 대신해요.
- 편집기의 효과 미리보기는 단순화했어요. 단어 등장은 편집 중에 단어를 나누지 않고 떠오르기로 보여 줘요. 저장본을 건드리지 않으려는 선택이에요.
- 사이트 CSS·JS와의 실제 조합은 브라우저에서 확인해야 해요. 우리가 확인한 것은 우리 효과끼리의 충돌이에요.
- 코드 정리는 100자를 강제하지 않아요. 문자열이나 긴 속성 값 자체를 잘라서까지 줄을 맞추지 않아요.

다음 편은 이 시리즈의 마지막이에요. 확인하지 못한 채 남긴 것들과, 저장소 밖에 두고 온 검사 30종 이야기예요.
