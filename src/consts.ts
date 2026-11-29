// 블로그 전역 정보입니다. 이 파일만 고치면 제목·소개·링크가 한 번에 바뀝니다.
export const SITE = {
  /** 사이트 제목 (브라우저 탭, OG 태그) */
  title: '채지훈 · Dev Blog',
  /** 짧은 이름 (헤더 로고) */
  shortTitle: 'DUChae.dev',
  /** 사이트 소개 (홈·RSS·OG 설명) */
  description:
    '프론트엔드 개발자 채지훈의 기술 블로그입니다. 웹 UI 구현, 성능, 개발 도구와 AI 에이전트 활용을 기록합니다.',
  /** 배포 도메인. Cloudflare Pages 또는 커스텀 도메인으로 바꾸면 astro.config.mjs 의 site 도 이 값을 씁니다. */
  url: 'https://duchae-blog.pages.dev',
  author: '채지훈',
  role: 'Frontend Developer',
  github: 'https://github.com/DUChae',
  /** 공개해도 되는 메일이 생기면 채워 주세요. 빈 값이면 화면에 나오지 않습니다. */
  email: '',
  locale: 'ko_KR',
  lang: 'ko',
  /** 글 목록 한 페이지에 보여 줄 개수 */
  postsPerPage: 10,
};

export const NAV = [
  { href: '/', label: '홈' },
  { href: '/blog/', label: '글' },
  { href: '/about/', label: '소개' },
];
