/**
 * Mermaid 다이어그램: 렌더링이 필요한 글에서만 불러옵니다.
 * 번들을 가볍게 유지하려고 mermaid 는 CDN(jsDelivr)의 ESM 빌드를 동적으로 가져옵니다.
 * (빌드 결과물에 1MB 가 넘는 다이어그램 엔진이 들어가지 않습니다.)
 */
const MERMAID_VERSION = '11.12.2';
const MERMAID_ESM = `https://cdn.jsdelivr.net/npm/mermaid@${MERMAID_VERSION}/dist/mermaid.esm.min.mjs`;

const nodes = Array.from(document.querySelectorAll<HTMLElement>('.mermaid'));

if (nodes.length > 0) {
  for (const node of nodes) {
    node.dataset.source = node.textContent ?? '';
  }

  const currentTheme = () =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default';

  const mermaid = await import(/* @vite-ignore */ MERMAID_ESM)
    .then((module) => module.default ?? module)
    .catch((error) => {
      console.warn('[mermaid] 다이어그램 엔진을 불러오지 못했습니다.', error);
      return null;
    });

  if (mermaid) {
    const render = async () => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: currentTheme(),
        fontFamily:
          "'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
        flowchart: { curve: 'basis', padding: 14, useMaxWidth: false },
        sequence: { useMaxWidth: true },
        gantt: { useMaxWidth: true },
      });

      for (const node of nodes) {
        node.removeAttribute('data-processed');
        node.textContent = node.dataset.source ?? '';
      }

      try {
        await mermaid.run({ nodes, suppressErrors: true });
      } catch (error) {
        console.warn('[mermaid] 렌더링에 실패해 원문을 남깁니다.', error);
      }
    };

    await render();

    document.addEventListener('themechange', () => {
      void render();
    });
  }
}
