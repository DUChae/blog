# DU · Dev Blog

Product Engineer DU의 기술 블로그입니다. **Astro** 정적 사이트이고, **Obsidian 비공개 볼트**에서 공개할 글만 골라 옮겨 발행합니다.

- 사이트: <https://blog-bvb.pages.dev>
- 볼트: `DUChae/Obsidian` (비공개) — 이 저장소와 완전히 분리되어 있습니다.

## 무엇이 들어 있나

| 기능 | 구현 |
| --- | --- |
| 정적 사이트 | Astro 5 (SSG, 출력 `dist/`) |
| 스타일 | Tailwind CSS 4 (`@tailwindcss/vite`) |
| 코드 하이라이트 | Shiki · 라이트/다크 듀얼 테마 |
| 표 | GitHub Flavored Markdown |
| 다이어그램 | Mermaid (브라우저에서 렌더 · CDN ESM 을 그때만 로드 · 테마 전환 시 다시 그림) |
| 테마 | 라이트/다크 수동 전환 + `prefers-color-scheme` 기본값, 첫 페인트 전 적용 |
| 언어 | KO / EN 토글 (헤더 · 선택은 `localStorage['lang']`) — 빌드 때 두 언어를 함께 그려 두고 CSS 로 한쪽만 보여 줌 |
| 피드·검색 | RSS(`/rss.xml`), Sitemap(`/sitemap-index.xml`), robots.txt |
| SEO | canonical, Open Graph, Twitter Card, JSON-LD(BlogPosting) |

## 로컬에서 실행

Node 22 이상이 필요합니다(`.nvmrc`).

```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # dist/ 생성
npm run preview   # 빌드 결과 미리보기
```

## 언어 (KO / EN)

헤더 오른쪽의 **KO / EN** 버튼으로 화면 문구를 바꿉니다. 새로고침이 없고 깜빡이지 않습니다.

- `BaseLayout.astro` 의 인라인 스크립트가 첫 페인트 전에 `localStorage['lang']` 을 읽어 `html[data-lang]` 을 정합니다.
- 번역은 **빌드할 때 두 언어를 같이** 그려 두고, `global.css` 의 규칙으로 한쪽만 보여 줍니다.

  ```css
  [data-lang='en'] .i18n-ko { display: none !important; }
  [data-lang='ko'] .i18n-en { display: none !important; }
  ```

- 그래서 Astro 파일에서는 두 언어를 나란한 두 `<span>` 으로 적습니다.

  ```astro
  <span class="i18n-ko">최근 글</span><span class="i18n-en">Recent posts</span>
  ```

- `aria-label` 처럼 마크업을 넣을 수 없는 속성은 두 값을 함께 두고 JS 가 골라 넣습니다.

  ```astro
  <nav data-i18n-aria-ko="주 메뉴" data-i18n-aria-en="Main menu"></nav>
  ```

- 버튼은 `langchange` 이벤트를 보내고, `src/lib/i18n.ts` 의 `applyLang()` 이 `html[lang]` 과 aria-label 을 맞춥니다.
- 카테고리 칩의 영문 표기는 `src/lib/i18n.ts` 의 `CATEGORY_LABELS_EN` 에서 고칩니다.
- 글의 영어판은 `src/content/translations/en/<원문과 같은 파일 이름>.md` 에 둡니다. 있으면 EN 모드에서 제목·설명·본문·목차가 영어로 바뀝니다. Obsidian 동기화는 이 폴더를 건드리지 않습니다.

  ```yaml
  ---
  title: "English title"
  description: "One to three sentences."
  translatedFrom: 2026-11-28T11:22:09.729Z # 번역 기준이 된 원문의 updatedDate (없으면 date)
  ---
  ```

- 원문의 `updatedDate` 가 `translatedFrom` 보다 새로우면 EN 모드에서 "원문이 번역 뒤에 바뀌었다"는 안내가 붙습니다. 원문을 고친 뒤에는 영어판도 고치고 `translatedFrom` 을 맞춰 주세요.
- 영어판이 없는 글(`lang: 'ko'`)을 EN 모드에서 열면 본문 위에 *Korean original — English translation is not available yet.* 안내가 붙습니다.
- 영어판이 있는 글은 `/en/blog/<slug>/` 주소로도 나갑니다(`src/pages/en/blog/[...slug].astro`). 이 주소는 언어를 EN으로 고정해 열고, 두 주소가 `hreflang`으로 서로를 가리킵니다. 검색(Pagefind) 색인에는 한국어 주소만 들어갑니다.

## Cloudflare Pages 연결 (3단계)

1. Cloudflare 대시보드 → **Workers & Pages → Create → Pages → Connect to Git** 에서 이 저장소(`DUChae/blog`)를 고릅니다.
2. 빌드 설정을 아래 값으로 넣습니다.

   | 항목 | 값 |
   | --- | --- |
   | Framework preset | `Astro` |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | 환경 변수 (선택) | `NODE_VERSION` = `22` |

3. **Save and Deploy** 를 누릅니다. 이후 `main` 브랜치에 푸시할 때마다 자동으로 다시 배포됩니다.

> 첫 배포 주소가 `https://<프로젝트이름>.pages.dev` 로 나옵니다. 주소가 `https://blog-bvb.pages.dev` 와 다르면 `src/consts.ts` 의 `url` 을 실제 주소로 바꿔 주세요. Sitemap·RSS·OG 태그가 이 값을 씁니다.
>
> 커스텀 도메인을 붙일 때도 같은 값을 바꾸면 됩니다.

## Obsidian → 블로그 동기화

비공개 볼트의 노트 전체가 아니라, **`개인/Tech/` 아래에서 `publish: true` 를 직접 적은 노트만** 이 저장소로 옮겨집니다.

### 1) 글에 공개 표시하기

노트 맨 위 frontmatter 에 한 줄을 넣습니다.

```yaml
---
title: "Tailwind v4 도입 메모"   # 없으면 첫 번째 # 제목을 씁니다
description: "한두 문장 요약"     # 없으면 첫 문단에서 만듭니다
created: 2026-11-20              # date 가 없으면 created → updated → 커밋 날짜 순
tags: [css, tailwind]
category: "프론트엔드"            # 목록의 카테고리 칩 분류
series: "CSS 다시 보기"         # 같은 시리즈 글을 묶어서 보여 줌
seriesOrder: 1                  # 시리즈 안 순서
publish: true                    # ★ 공개는 이 한 줄로만 결정됩니다
---
```

- `publish` 값이 **boolean `true`** 일 때만 나갑니다. `"true"` 문자열도 허용하지만, `false`·빈 값·오타는 모두 비공개입니다.
- `draft: true` 가 있으면 `publish: true` 여도 나가지 않습니다.
- 폴더를 옮겨도 slug 는 파일 이름에서 만들어지고, 이름이 겹치면 `-2` 가 붙습니다.
- 공개를 취소하려면 `publish: true` 를 지우고 동기화를 다시 돌리면 됩니다. 이전에 옮긴 글은 자동으로 지워집니다.
- 영어판은 같은 폴더에 `<노트>.en.md` 로 둡니다(frontmatter `title`, `description`, `translatedFrom`). 원문이 공개될 때만 `src/content/translations/en/<slug>.md` 로 함께 옮겨지고, 원문 공개를 취소하면 같이 지워집니다.

### 2) 토큰 만들기 (한 번만)

볼트를 읽을 수 있는 권한만 주는 토큰을 만듭니다.

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
2. **Repository access**: `Only select repositories` → `DUChae/Obsidian`
3. **Permissions → Repository permissions → Contents**: `Read-only`
4. 만료일을 정하고 생성한 뒤, 토큰 값을 복사합니다.

이 저장소의 **Settings → Secrets and variables → Actions → New repository secret** 에서 이름 `OBSIDIAN_TOKEN`, 값에 붙여 넣습니다.

### 3) 동기화 실행

**Actions 탭 → Obsidian 글 동기화 → Run workflow**. `dry_run` 을 `true` 로 두면 파일을 쓰지 않고 무엇이 올라갈지 로그로만 확인할 수 있습니다.

워크플로가 하는 일:

1. 볼트를 임시로 내려받아 `개인/Tech/` 아래 `.md` 만 검사합니다.
2. 옵시디언 문법을 표준 마크다운으로 바꿉니다.
   - `![[이미지.png|400]]` → `<img src="/images/vault/...">` (이미지 파일도 함께 복사)
   - `[[노트]]`, `[[경로/노트|표시]]` → 공개한 노트면 링크, 아니면 글자만 (깨진 링크를 만들지 않음)
   - `> [!tip] 제목` → 굵은 제목이 붙은 인용, `==강조==` → `<mark>`, `%%주석%%` → 삭제
   - 코드 블록 안의 문법은 건드리지 않습니다.
3. `npm ci && npm run build` 로 **빌드가 통과하는지 먼저 확인**합니다. 깨지는 글은 커밋하지 않습니다.
4. 바뀐 파일이 `src/content/blog/`, `public/images/vault/`, `.sync-manifest.json` 안에 있는지 검사한 뒤 커밋·푸시합니다.

동기화는 **바뀐 것만 씁니다.** 글은 완성된 결과 문자열을, 이미지는 바이트를 기존 파일과 비교해서 같으면 건너뜁니다. 추가·수정·삭제가 0건인 실행은 `.sync-manifest.json` 도 다시 쓰지 않으므로, 볼트를 다시 훑기만 한 실행에서는 커밋이 생기지 않습니다. 실행 로그 마지막 줄의 `추가 N · 수정 N · 유지 N · 삭제 N` 으로 무엇이 바뀌었는지 확인할 수 있습니다.

매일 09:10 ~ 18:40 KST 에 30분마다 자동으로 돕니다(`.github/workflows/sync-obsidian.yml` 의 `schedule`). 바로 반영하려면 Actions 탭에서 직접 실행하세요.

### 안전장치

- 스크립트가 읽는 범위는 `개인/Tech/` 하나뿐입니다. `중요.md`, `프로젝트/`, 루트 노트는 열지 않습니다.
- 경로가 `src/content/blog/` 밖으로 벗어나면 즉시 중단합니다.
- 지우는 대상은 **이전에 스크립트가 만든 파일**(`.sync-manifest.json` 기록 + `source: obsidian`)뿐입니다. 손으로 쓴 글은 건드리지 않습니다.
- 커밋 전 변경 파일 목록을 검사해서, 동기화가 만질 수 없는 파일이 바뀌면 워크플로를 실패시킵니다.
- 토큰·비밀번호처럼 보이는 문자열이 글에 있으면 로그에 경고를 남깁니다(자동 차단은 하지 않으니 공개 전에 확인).

## 글 직접 쓰기

`src/content/blog/<카테고리>/<slug>.md` 에 파일을 만들면 됩니다. Obsidian 을 거치지 않아도 됩니다.
글은 frontmatter 의 `category` 와 같은 이름의 하위 폴더에 둡니다(예: `src/content/blog/프론트엔드/클로저.md`).
주소는 폴더와 관계없이 `/blog/<slug>/` 로 유지됩니다 — 파일 이름만 URL 이 됩니다.

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `title` | ✔ | 글 제목 |
| `date` | ✔ | 발행일 (`2026-11-29`) |
| `description` | | 목록·SEO 설명. 없으면 빈 값 |
| `updatedDate` | | 마지막 수정일 |
| `tags` | | 문자열 배열 |
| `draft` | | `true` 면 운영 빌드에서 빠짐 |
| `source` | | `manual`(기본) / `obsidian` |
| `category` | | 주제 분류. 글을 두는 하위 폴더 이름이 되고, `/blog` 상단 칩으로 걸러 봅니다 (예: `프론트엔드`, `백엔드`, `CS·알고리즘`, `AI·도구`, `트러블슈팅·회고`) |
| `series` | | 시리즈 이름. 같은 시리즈는 글 상단과 `/blog` 시리즈 묶음에 함께 나옵니다 |
| `seriesOrder` | | 시리즈 안 순서(숫자, 작을수록 앞). 없으면 날짜 순 |
| `lang` | | 본문 언어. `ko`(기본) / `en`. EN 모드에서 `ko` 글에는 번역이 없다는 안내가 붙습니다 |

```bash
node scripts/sync-from-obsidian.mjs --vault-dir ~/Obsidian --dry-run   # 로컬 볼트로 미리보기
```

## 폴더 구조

```
src/
  consts.ts               # 사이트 이름·소개·GitHub 링크 (여기만 고치면 됨)
  content.config.ts       # 글 frontmatter 스키마
  content/blog/           # 주제별 하위 폴더 + 글 (동기화 결과 포함)
  components/             # Header, Footer, BaseHead, PostListItem
  layouts/BaseLayout.astro
  lib/posts.ts            # 정렬·날짜·읽기 시간
  lib/i18n.ts             # 언어 토글 도우미, aria-label, 카테고리 영문 표기
  pages/
    index.astro           # 홈
    blog/index.astro      # 글 목록
    blog/[...slug].astro  # 글 본문(+목차, 이전/다음)
    about.astro           # 소개
    rss.xml.ts
    404.astro
  scripts/mermaid.ts      # 다이어그램 렌더 (해당 글에서만 로드)
  styles/global.css       # 디자인 토큰·본문 스타일
plugins/markdown.mjs      # mermaid 코드블록 변환, 표 스크롤 래퍼
scripts/sync-from-obsidian.mjs
public/                   # favicon, robots.txt, og-default, images/vault
.github/workflows/        # build.yml(빌드 확인), sync-obsidian.yml(동기화)
```

## 바꿔야 할 곳

- `src/consts.ts` — 사이트 제목, 소개, `url`, GitHub 링크. `url` 은 `astro.config.mjs` 의 `site` 와 자동으로 연결됩니다.
- `src/pages/about.astro` — 소개 문단과 기술 목록.
- `public/og-default.png` — 홈·목록 페이지의 공유 미리보기 이미지(1200×630). 홈 히어로에서 메뉴·버튼·통계를 숨기고 찍은 화면이라, 히어로를 바꾸면 다시 찍어야 합니다.
- 글 페이지의 미리보기는 빌드 때 `src/pages/og/[lang]/[slug].png.ts` 가 satori + sharp 로 제목을 넣어 만듭니다(`/og/ko/<slug>.png`, 영어판은 `/og/en/<slug>.png`). 서체는 `src/assets/fonts/BlackHanSans-Regular.ttf`(OFL)이고, 이 서체에 없는 `·`·`–`·이모지는 바꾸거나 뺍니다.
- `src/scripts/mermaid.ts` — Mermaid 엔진 버전(`MERMAID_VERSION`, 기본 11.12.2).
- `public/robots.txt` — Sitemap 주소.
