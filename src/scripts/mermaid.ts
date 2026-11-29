/**
 * Mermaid 다이어그램: 렌더링이 필요한 글에서만 mermaid 번들을 동적으로 불러옵니다.
 * 테마를 바꾸면 같은 원문으로 다시 그립니다.
 */
const nodes = Array.from(document.querySelectorAll<HTMLElement>('.mermaid'));

if (nodes.length > 0) {
  for (const node of nodes) {
    node.dataset.source = node.textContent ?? '';
  }

  const { default: mermaid } = await import('mermaid');

  const currentTheme = () =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default';

  const render = async () => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: currentTheme(),
      fontFamily:
        "'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
      flowchart: { curve: 'basis', padding: 14, useMaxWidth: true },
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
