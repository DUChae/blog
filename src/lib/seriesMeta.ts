/**
 * 시리즈 하나에 붙는 고정 주소(id)와 라이브 사이트 링크.
 *
 * - id: /series/#<id> 로 바로 들어올 수 있게 ASCII 슬러그로 둡니다.
 *   한글 시리즈 이름을 그대로 쓰면 주소가 인코딩되어 길어지고, 이름을 고치면 링크가 깨집니다.
 * - liveUrl: 외부에서 실제로 열리는 것을 확인한 공개 주소만 넣습니다.
 *   사내망·그룹웨어 전용처럼 로그인 벽 뒤에 있는 주소는 넣지 않습니다.
 */

export interface SeriesMeta {
  /** URL 해시로 쓰는 ASCII id */
  id: string;
  /** 공개 접속이 확인된 라이브 사이트 주소 */
  liveUrl?: string;
  /** 라이브 사이트 첫 화면 캡처(공개 화면). 팝업이 가리는 사이트는 공개 로고 카드로 대체합니다. */
  liveImage?: string;
  /** 카드에 쓰는 사이트 이름 */
  liveName?: string;
  /** 카드 설명 (한국어) */
  liveDescription?: string;
  /** 카드 설명 (영어) */
  liveDescriptionEn?: string;
}

const SERIES_META: Record<string, SeriesMeta> = {
  // 프로젝트 기록 — 공개 라이브 사이트가 있는 시리즈
  '블로그 만들기': {
    id: 'du-blog',
    liveUrl: 'https://blog-bvb.pages.dev',
    liveImage: '/images/live/du-blog.svg',
    liveName: 'DU.dev',
    liveDescription: '지금 보고 있는 이 블로그입니다. Astro로 만들고 Obsidian 글을 동기화해 발행합니다.',
    liveDescriptionEn: 'This blog itself, built with Astro and published from Obsidian notes.',
  },
  '멀티 테넌트 구축기': {
    id: 'multi-tenant',
    liveUrl: 'https://xn--3v0bj0a12bq1ad54e.kr',
    liveImage: '/images/live/multi-tenant.svg',
    liveName: '동네꿀단지',
    liveDescription: '지역마다 서브도메인이 갈리는 멀티 테넌트 사이트를 하나의 코드로 운영합니다.',
    liveDescriptionEn: 'A multi-tenant site where each region gets its own subdomain, run from one codebase.',
  },
  '공공 웹사이트 구축기': {
    id: 'kofice-pic-hub',
    liveUrl: 'https://kofice.or.kr/pic-hub/',
    liveImage: '/images/live/kofice-pic-hub.svg',
    liveName: 'PIC Hub',
    liveDescription: '한-아세안 문화혁신 프로젝트의 공개 웹사이트입니다.',
    liveDescriptionEn: 'The public website for the ASEAN-Korea Partnership Project for Innovative Culture.',
  },
  '챗봇 구축기': {
    id: 'chatbot',
    liveUrl: 'https://i-web.kr',
    liveImage: '/images/live/chatbot.svg',
    liveName: '아이웹',
    liveDescription: '홈페이지 제작 플랫폼에 붙인 AI 상담 챗봇이 실제로 답하는 공개 사이트입니다.',
    liveDescriptionEn: 'The public site where the AI support chatbot answers real questions.',
  },

  // 프로젝트 기록 — 사내 도구라 공개 주소가 없는 시리즈
  'AI 코드 생성 도구, 4월부터 지금까지': { id: 'ai-code-generator' },
  'AI 문서 생성기 구축기': { id: 'ai-document-generator' },
  '미디어 최적화 서비스 구축기': { id: 'media-optimization' },
  '음원 정산 자동화 구축기': { id: 'royalty-settlement' },
  '웹 캡처 서비스 구축기': { id: 'web-capture' },
  '웹빌더 에디터 고도화기': { id: 'web-builder-editor' },
  'AI 사용량 통합 대시보드 구축기': { id: 'ai-usage-dashboard' },
  '데스크톱 펫 구축기': { id: 'desktop-pet' },

  // 학습 기록
  JavaScript: { id: 'javascript' },
  'Next.js': { id: 'nextjs' },
  Python: { id: 'python' },
  JSP: { id: 'jsp' },
  Java: { id: 'java' },
  'Spring Boot': { id: 'spring-boot' },
  'Software-Engineering': { id: 'software-engineering' },
  'Nobel-prize': { id: 'nobel-prize' },
};

/** 표에 없는 새 시리즈도 같은 이름이면 늘 같은 id 를 갖도록 이름에서 만듭니다. */
function fallbackId(name: string): string {
  let hash = 5381;
  for (let index = 0; index < name.length; index += 1) {
    hash = ((hash << 5) + hash + name.charCodeAt(index)) >>> 0;
  }
  return `series-${hash.toString(36)}`;
}

export function seriesMeta(name: string): SeriesMeta {
  return SERIES_META[name.trim()] ?? { id: fallbackId(name) };
}
