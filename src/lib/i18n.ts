/**
 * 블로그 언어 토글 (KO / EN) 도우미.
 *
 * 번역은 빌드 때 정적으로 두 언어를 같이 그려 두고, html[data-lang] 값으로
 * 한쪽만 보이게 합니다(`.i18n-ko` / `.i18n-en`, global.css).
 * 그래서 언어를 바꿔도 새로고침도, 깜빡임도 없습니다.
 */

export const LANG_STORAGE_KEY = 'lang';

export type Lang = 'ko' | 'en';

/** 저장된 값이 이상해도 항상 'ko' | 'en' 중 하나로 만듭니다. */
export function normalizeLang(value: unknown): Lang {
  return value === 'en' ? 'en' : 'ko';
}

/**
 * 지금 언어를 문서에 반영합니다. (브라우저에서만 동작)
 * - html[data-lang] : CSS 가 한쪽 언어를 숨깁니다.
 * - html[lang]      : 화면 낭독기·번역기가 읽는 언어
 * - [data-i18n-aria-ko|en] : 두 언어를 함께 가진 aria-label
 */
export function applyLang(value: unknown): Lang {
  const lang = normalizeLang(value);
  if (typeof document === 'undefined') return lang;

  const root = document.documentElement;
  root.dataset.lang = lang;
  root.lang = lang;

  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n-aria-ko]')) {
    const text = lang === 'en' ? element.dataset.i18nAriaEn : element.dataset.i18nAriaKo;
    if (text) element.setAttribute('aria-label', text);
  }

  return lang;
}

/** 카테고리 이름의 영문 표기. 목록·배지에서만 쓰고, 글이 가진 값은 한글 그대로 둡니다. */
export const CATEGORY_LABELS_EN: Record<string, string> = {
  프론트엔드: 'Frontend',
  백엔드: 'Backend',
  'CS·알고리즘': 'CS & Algo',
  'AI·도구': 'AI & Tools',
  '트러블슈팅·회고': 'Troubleshooting',
  미분류: 'Uncategorized',
};

export function categoryLabelEn(name: string): string {
  return CATEGORY_LABELS_EN[name] ?? name;
}

/** 시리즈 이름의 영문 표기. 영어 이름이 없는 시리즈는 원래 이름을 그대로 씁니다. */
export const SERIES_LABELS_EN: Record<string, string> = {
  '멀티 테넌트 구축기': 'Building a multi-tenant platform',
  'AI 코드 생성 도구, 4월부터 지금까지': 'An AI code generation tool, April to now',
  'AI 문서 생성기 구축기': 'Building an AI document generator',
  '미디어 최적화 서비스 구축기': 'Building a media optimization service',
  '공공 웹사이트 구축기': 'Building a public-sector website',
  '블로그 만들기': 'Building this blog',
  '음원 정산 자동화 구축기': 'Automating music royalty settlement',
  '챗봇 구축기': 'Building an AI chatbot',
  '웹 캡처 서비스 구축기': 'Building a web capture service',
  '웹빌더 에디터 고도화기': 'Modernizing a web builder editor',
  'AI 사용량 통합 대시보드 구축기': 'Building a unified AI usage dashboard',
  '데스크톱 펫 구축기': 'Building a desktop pet',
};

export function seriesLabelEn(name: string): string {
  return SERIES_LABELS_EN[name] ?? name;
}
