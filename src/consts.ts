// 블로그 전역 정보입니다. 이 파일만 고치면 제목·소개·링크가 한 번에 바뀝니다.
export const SITE = {
  /** 사이트 제목 (브라우저 탭, OG 태그) */
  title: 'DU · Dev Blog',
  /** 짧은 이름 (헤더 로고) */
  shortTitle: 'DU.dev',
  /** 사이트 소개 (홈·RSS·OG 설명) */
  description:
    'Product Engineer DU의 기술 블로그입니다. 웹 UI와 백엔드, AI 에이전트를 엮어 제품을 끝까지 만드는 과정을 기록합니다.',
  /** 배포 도메인. Cloudflare Pages 또는 커스텀 도메인으로 바꾸면 astro.config.mjs 의 site 도 이 값을 씁니다. */
  url: 'https://blog-bvb.pages.dev',
  /** 닉네임. 화면·RSS·구조화 데이터에 모두 이 이름을 씁니다. */
  author: 'DU',
  role: 'Product Engineer',
  /** 홈 히어로에서 한 줄로 보여 주는 일의 범위 */
  tagline: '웹 UI와 백엔드, AI 에이전트를 엮어 제품을 끝까지 만듭니다.',
  /** 같은 문장의 영문판 (EN 모드에서 보입니다) */
  taglineEn: 'I build products end to end, weaving web UI, backend, and AI agents together.',
  github: 'https://github.com/DUChae',
  /** 공개해도 되는 메일이 생기면 채워 주세요. 빈 값이면 화면에 나오지 않습니다. */
  email: '',
  locale: 'ko_KR',
  lang: 'ko',
  /** 글 목록 한 페이지에 보여 줄 개수 */
  postsPerPage: 10,
};

export const NAV = [
  { href: '/', label: '홈', labelEn: 'Home' },
  { href: '/blog/', label: '글', labelEn: 'Posts' },
  { href: '/series/', label: '시리즈', labelEn: 'Series' },
  { href: '/about/', label: '소개', labelEn: 'About' },
];
