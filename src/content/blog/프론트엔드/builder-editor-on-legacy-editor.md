---
title: "에디터 초기화 코드가 저장소 밖에 있었어요: 레거시 에디터에 편집 UI를 얹은 방법"
description: "코드만 고칠 수 있던 레거시 Summernote 에디터를 클릭·드래그 편집 화면으로 바꿨어요. 초기화 코드와 저장 엔드포인트를 볼 수 없는 상태에서 MutationObserver와 XHR 래핑으로 붙인 코드, SortableJS를 걷어낸 이유, 그리고 대형 제품 안의 모듈이라는 조건이 만든 제약을 정리했어요."
date: 2026-09-18
tags: ["Summernote", "JavaScript", "레거시", "에디터", "MutationObserver"]
category: "프론트엔드"
series: "웹빌더 에디터 고도화기"
seriesOrder: 1
source: obsidian
---

웹빌더로 만든 사이트의 글 편집기는 Summernote 0.8.18 그대로였어요. 문단을 옮기거나 이미지를 바꾸려면 HTML 코드를 직접 열어 고쳐야 했고, 그 방법을 아는 사람만 레이아웃을 손볼 수 있었어요. 버튼 수십 개가 늘어선 툴바와 모달 대화상자는 기능은 많았지만, 사이트 주인에게는 편집기가 아니라 개발 도구에 가까웠어요.

이 에디터는 단독 앱이 아니에요. 큰 웹빌더 제품 안에서 글 편집 화면을 맡는 모듈이고, 서버가 페이지를 그릴 때 include 한 줄로 조립돼요. 같은 자산이 여러 고객 사이트의 스킨 위에서 각자의 레이아웃·CSS와 함께 돌아가요. 그래서 목표는 "앱 하나 만들기"가 아니라 **"남의 제품 안에 끼워 넣어도 그 제품을 깨지 않는 부품 만들기"**였어요.

> **요약**
> 위치: 단독 서비스가 아니라 큰 웹빌더 제품 안에 include 한 줄로 조립되는 편집 모듈이에요.
> 제약: 에디터 초기화 코드와 본문 저장 엔드포인트가 저장소 밖에 있었고, 같은 화면의 다른 기능이 편집 상태를 따로 관리했어요.
> 결정: 초기화 코드를 찾아 고치는 대신 화면 상태를 관찰해서 붙였고, 드래그는 라이브러리를 걷어내고 직접 구현했어요.
> 결과: 빌드 도구 없이 정적 자산 4,488줄 플러그인으로 20여 개 기능을 얹었고, 기존 블록 편집과 AI 수정 기능은 한 줄도 고치지 않았어요(작업일 6일, 커밋 33건). 개발을 마치고 운영 서비스에 적용했어요. 실제 이탈률 같은 정량 지표는 아직 측정하지 않았어요.

## 레고 조각 하나를 맡았어요

이 프로젝트에서 가장 먼저 한 일은 코드를 쓰는 게 아니라 경계를 확인하는 일이었어요. 큰 제품 안의 부품은 자유도가 낮아요. 내가 만든 화면이 문제없이 돌아가는 것만으로는 부족하고, 다른 사이트 100곳에서도 같은 방식으로 돌아가야 해요.

| 제약 | 확인한 내용 | 그래서 정한 것 |
| --- | --- | --- |
| 에디터 코어 | 수동 패치가 여러 번 얹혀 있어 통째로 교체할 수 없어요 | 코어 파일은 건드리지 않고 플러그인으로만 붙여요 |
| 초기화 코드 | `.summernote({...})` 호출부가 저장소 밖에 있고 접근 권한도 없어요 | 옵션을 바꾸는 대신 화면 상태를 관찰해요 |
| 본문 저장 | 저장 엔드포인트의 요청·응답 형식을 모르고, 접근 권한도 없어요 | 요청을 감싸서 성공 여부만 추정해요 |
| 같은 화면의 다른 기능 | 블록 드래그와 AI 수정이 편집 상태를 독자적으로 관리해요 | 그 코드의 상태 클래스만 읽고, 쓰지는 않아요 |
| 빌드 환경 | 빌드 도구도 패키지 관리자도 없어요 | `<script>` include로 로드되는 정적 자산만 만들어요 |

이 표가 이후 판단의 기준이 됐어요. "고칠 수 있는 것"이 스킨 폴더의 새 파일과 include 한 줄뿐이었으니, 설계도 그 안에서 끝나야 했어요.

제품에 붙는 코드는 이게 전부예요. 자산 주소에 수정 시각을 붙이는 것까지가 배포의 전부였어요.

```php
<!-- 스킨의 글 편집 화면 자리: include 한 줄 -->
<?php include __DIR__ . '/editor/editor.php'; ?>
```

```php
<?php $v = filemtime(__DIR__ . '/editor/editor.js'); ?>
<link rel="stylesheet" href="/skins/editor/editor.css?v=<?= $v ?>">
<script src="/skins/summernote/summernote.js"></script>
<script src="/skins/summernote/lang/summernote-ko-KR.js"></script>
<script src="/skins/editor/editor.js?v=<?= $v ?>"></script>
```

로딩 순서에는 이유가 있어요. 코어 → 로케일 → 플러그인 순서가 틀리면 플러그인 등록 함수가 `$.summernote`를 못 찾고 조용히 반환해요. 오류도 나지 않으면서 화면 전환 버튼과 임시저장 UI가 그냥 안 나타나요. 한 번 이 순서로 하루를 날린 뒤로는 이 순서를 주석으로 못 박고, 순서가 틀리면 등록 검사에서 걸리게 했어요.

## 구형 툴바를 걷어내고 화면 위에서 고치게 했어요

기존 화면은 위쪽에 버튼 수십 개가 늘어선 툴바와, 이미지·링크·표를 고칠 때 뜨는 모달로 되어 있었어요. 무엇을 바꾸려면 먼저 코드를 열거나 어느 버튼인지 찾아야 했어요.

툴바를 새로 만드는 건 초기화 코드를 고칠 수 없어서 불가능했어요. 대신 화면 전환 스위치 세 개를 실행 취소 버튼 옆에 끼워 넣고, 그 뒤로는 툴바를 관찰했어요. 중복된 코드 보기 버튼이 생기면 그때그때 지우고, 새 흐름과 겹치는 레거시 버튼은 CSS로 감췄어요. 레거시 버튼을 지우는 게 아니라, 새 UI가 앞에 서고 나머지는 뒤로 물러나게 한 거예요.

편집은 모달 대신 대상 옆에서 이뤄져요. 요소에 마우스를 올리면 테두리·태그 라벨·"설정" 버튼이 뜨고, 설정 패널은 그 요소 옆에 붙어요. 이미지는 클릭하면 크롭 창이 열리고, 색은 그 자리에서 고르고, 아이콘은 목록에서 검색해 바꿔요. 크롭·코드 정리·색상 도구는 편집할 때만 로드해요.

겉모습도 레거시 기본 스타일 위에 덧칠하지 않고 새로 썼어요. 색·간격·모서리·테두리를 변수로 두고 화면의 라이트/다크 설정을 따라가게 했고, 떠 있는 패널은 반투명 유리 배경으로 뒤 내용을 가리지 않게 했어요. 스타일 파일은 1,357줄이에요.

## 초기화 코드를 찾는 대신 관찰했어요

에디터가 지금 편집 가능한 상태인지 알아야 오버레이와 핸들을 띄울 수 있어요. 보통은 초기화 옵션이나 콜백에서 알려 주지만, 그 코드를 볼 수 없었어요.

대신 화면에 이미 있는 신호를 읽었어요. 블록 편집 기능이 편집이 켜지고 꺼질 때 특정 요소의 클래스 다섯 개를 토글하고 있었어요. 그 클래스 변화를 `MutationObserver`로 보면 편집 활성 상태를 알 수 있었어요. 기존 코드는 한 줄도 바꾸지 않았어요.

```javascript
// 실제 코드에서 사내 클래스 이름을 걷어내고 뼈대만 남겼어요.
const EDIT_ON = ['block-toolbar-open', 'block-selected', 'block-dragging'];
const root = document.querySelector('.blockList');
let active = false;

const isEditing = () => EDIT_ON.some((name) => root.classList.contains(name));

new MutationObserver(() => {
  const next = isEditing();
  if (next === active) return;          // 같은 상태면 아무것도 하지 않아요
  active = next;
  overlay.setEnabled(next);             // 오버레이·핸들·패널을 함께 켜고 꺼요
}).observe(root, { attributes: true, attributeFilter: ['class'] });
```

관찰은 단방향으로만 썼어요. 그 다섯 개 클래스를 우리가 쓰면 두 기능이 서로의 상태를 밟고 지나가면서 깜빡여요. 읽기만 하면 그런 충돌이 생기지 않아요.

본문 저장도 같은 방식이에요. 저장 엔드포인트를 직접 호출할 수는 없지만, 에디터가 저장할 때 `XMLHttpRequest`나 `fetch`를 쓴다는 것은 알 수 있어요. 두 함수를 한 번 감싸서, 요청 본문에 이 에디터의 HTML이 들어 있는지로 저장 요청을 판별했어요.

```javascript
const open = XMLHttpRequest.prototype.open;
const send = XMLHttpRequest.prototype.send;
const isSaveUrl = (url) => typeof url === 'string' && /save/i.test(url);

XMLHttpRequest.prototype.open = function (method, url, ...rest) {
  this.__url = url;                        // 나중에 요청 본문과 함께 판정하려고 남겨요
  return open.call(this, method, url, ...rest);
};

XMLHttpRequest.prototype.send = function (body) {
  if (isSaveUrl(this.__url) && looksLikeEditorHtml(body)) {
    this.__requestBody = body;
    this.addEventListener('load', () => judgeSave(this));  // 성공/실패만 추정해요
  }
  return send.call(this, body);
};
```

판정은 네 가지를 봐요. 응답 코드가 2xx, 본문이 200자 미만, 오류 문구가 없음, 요청 본문에 이 에디터의 HTML이 있음이에요. 하나라도 어긋나면 "저장 안 됨"으로 남겨요. 저장됐다고 잘못 알려 주는 것보다, 다시 눌러야 한다고 알려 주는 편이 낫거든요. 판정 근거는 `localStorage`의 디버그 플래그를 켜면 콘솔에서 볼 수 있게 했어요.

## 오버레이는 매 프레임 다시 계산해요

마우스를 올린 요소에 테두리와 태그 라벨을 그리고 "설정" 버튼을 띄웠어요. 처음에는 마우스 이동과 스크롤 이벤트에 맞춰 좌표를 계산했는데, CSS 전환이 끝난 뒤나 레이아웃이 흔들릴 때 버튼이 뒤늦게 따라왔어요.

그래서 좌표를 이벤트가 아니라 프레임에 묶었어요. `requestAnimationFrame` 안에서 `elementFromPoint`로 지금 포인터 아래에 있는 요소를 매 프레임 다시 물어보는 방식이에요.

```javascript
let queued = false;
let pointer = { x: 0, y: 0 };

document.addEventListener('mousemove', (event) => {
  pointer = { x: event.clientX, y: event.clientY };
  if (queued) return;                    // 한 프레임에 한 번만 계산해요
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const under = document.elementFromPoint(pointer.x, pointer.y);
    const next = pickTarget(under) ?? (inRetainZone(pointer) ? current : null);
    if (next !== current) setTarget(next);
    else if (next) follow(pointer);       // 같은 대상이면 좌표만 갱신해요
  });
});
```

버튼으로 커서를 옮기는 동안 대상이 사라지는 문제도 있었어요. 매 프레임 "무엇 위에 있는가"로 유지 여부를 판단하면, 요소와 버튼 사이의 빈 공간에서 바로 숨겨져요. 대상 사각형을 40px 넓힌 "유지 구역"을 두고 그 안에서는 대상을 유지했어요. 스크롤 60회 동안 좌표를 다시 재지 않는다는 것을 대역 검사로 확인했어요.

## 드래그는 라이브러리를 걷어냈어요

처음에는 정렬 라이브러리로 드래그를 붙였어요. 그런데 "핸들만 움직이고 대상은 제자리에 있는" 버그가 났어요. 원인은 라이브러리가 드래그하는 동안 요소를 복제하고, 그 복제본에 `transform`을 거는 데 있었어요. `transform`이 걸린 요소는 안쪽 `position: fixed`의 기준점이 돼요. 화면 기준으로 떠 있어야 할 핸들이 복제본 기준으로 움직인 거예요.

라이브러리 동작을 우회하는 예외 처리를 쌓는 대신 필요한 동작만 직접 만들었어요.

```javascript
function moveElement(target, x, y) {
  const parent = target.parentNode;
  const siblings = [...parent.children].filter((node) => node !== target);
  const flexOrGrid = ['flex', 'grid'].includes(getComputedStyle(parent).display);
  const before = flexOrGrid
    ? siblings.find((node) => x < node.getBoundingClientRect().left + node.offsetWidth / 2)
    : null;
  parent.insertBefore(target, before ?? null);   // 형제 위치만 바꿔요
}
```

핸들은 처음부터 `body`에 붙이고 좌표만 갱신했어요. 대상 요소의 자식으로 넣으면 저장할 때 함께 딸려 들어가거든요. 이 결정이 다음 편의 주제이기도 해요.

포기한 것도 있어요. 여러 컨테이너 사이를 넘나드는 이동과 자동 스크롤은 직접 관리해야 했고, 라이브러리가 공짜로 주던 편의는 없어요. 대신 우리 화면에서 반드시 필요한 동작은 예외 없이 동작했어요.

## 편집 화면은 세 모드예요

편집 화면은 데스크톱, 모바일, 코드 세 모드로 나눴어요. 모바일 모드는 320~768px iframe에서 화면 폭을 프리셋, 숫자 입력, 양옆 핸들로 조절해요. 기본값은 375px이에요. iframe을 쓰는 이유는 사이트의 미디어 쿼리가 실제 폭에 반응하게 하려는 것이에요.

라이브러리는 여섯 개만 골라 썼어요. 코드 편집기, 코드 정리, 이미지 크롭, 이미지 압축, 알림, 색상 선택기이고 전부 MIT 라이선스예요. 전부 편집 모드에서만 로드해요. 방문자 화면에서는 편집기와 업로드 코드가 아예 로드되지 않아요.

## 접합의 대가

관찰로 붙이는 방식은 레거시를 건드리지 않는 대신, 확인하지 못한 것을 남겨요.

- 초기화가 다른 경로로 이뤄지면 툴바 필터가 적용되지 않아요.
- 저장 요청 형식이 예상과 다르면 "저장됨" 판정이 틀릴 수 있어요.
- 기존 블록 기능이 상태 클래스를 바꾸면 오버레이가 같이 꺼져요.

앞의 두 가지는 끝내 확인하지 못해서 "확인 필요"로 남겼어요. 세 번째는 드래그 중에는 기존 상태 변화를 무시하고 좌표를 블록 경계 안으로 제한해서 막았어요.

확인하지 못한 것을 확인한 것처럼 쓰지 않는 게 이 방식의 유일한 안전장치였어요.

바뀐 건 기능 목록이 아니라 쓰는 방식이었어요. 코드를 아는 사람만 레이아웃을 손볼 수 있던 화면이, 사이트 주인이 자기 눈으로 보고 끌고 고치는 화면이 됐어요. HTML을 직접 만져야 했던 진입 장벽을 낮추면 편집을 시작하다 포기하는 사람도 줄어들 거라고 봤어요. 다만 그 효과가 실제로 얼마였는지는 아직 재지 못했어요. 운영 로그로 편집 시작률과 중도 포기율을 재기 전까지는 수치로 말하지 않을게요.

다음 편은 그중에서도 가장 조용히 틀리는 문제, 편집 UI가 본문에 저장되는 이야기예요.
