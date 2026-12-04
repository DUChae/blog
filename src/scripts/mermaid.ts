/**
 * Mermaid 다이어그램: 렌더링이 필요한 글에서만 불러옵니다.
 * 번들을 가볍게 유지하려고 mermaid 는 CDN(jsDelivr)의 ESM 빌드를 동적으로 가져옵니다.
 * (빌드 결과물에 1MB 가 넘는 다이어그램 엔진이 들어가지 않습니다.)
 *
 * 언어 토글은 html[data-lang] 만 바꿔 다른 언어 영역을 display:none 으로 숨깁니다.
 * 숨은 영역은 폭·높이가 0 이라 그 상태로 그리면 빈 그림(또는 오류 그림)이 남습니다.
 * 그래서 화면에 자리를 잡은 것만 그리고, 토글로 새로 보이게 된 것은 그때 다시 그립니다.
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

  // 화면에 자리를 잡았는지. display:none 안이면 0 이라 크기를 잴 수 없습니다.
  const isLaidOut = (node: HTMLElement) => node.getClientRects().length > 0;

  // 원문으로 되돌려 다음에 다시 그릴 수 있게 합니다.
  const markPending = (node: HTMLElement) => {
    node.removeAttribute('data-processed');
    node.textContent = node.dataset.source ?? '';
    delete node.dataset.rendered;
    delete node.dataset.wide;
  };

  // 상자보다 훨씬 넓은 그림은 줄여 그리면 글씨가 읽히지 않습니다.
  // 좁은 화면에서는 자연 크기로 두고 상자 안에서만 가로로 넘기도록 CSS 에 알려 줍니다.
  const markWide = (node: HTMLElement) => {
    const svg = node.querySelector('svg');
    const natural = Number.parseFloat(svg?.getAttribute('width') ?? '');
    if (!Number.isFinite(natural)) return;
    if (natural > node.clientWidth * 1.5) node.dataset.wide = 'true';
    else delete node.dataset.wide;
  };

  const mermaid = await import(/* @vite-ignore */ MERMAID_ESM)
    .then((module) => module.default ?? module)
    .catch((error) => {
      console.warn('[mermaid] 다이어그램 엔진을 불러오지 못했습니다.', error);
      return null;
    });

  if (mermaid) {
    // 언어를 빠르게 두 번 바꿔도 그리기가 겹치지 않게 한 줄로 세웁니다.
    let queue: Promise<void> = Promise.resolve();

    const draw = async () => {
      const targets = nodes.filter((node) => node.dataset.rendered !== 'true' && isLaidOut(node));
      if (targets.length === 0) return;

      for (const node of targets) markPending(node);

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

      try {
        await mermaid.run({ nodes: targets, suppressErrors: true });
      } catch (error) {
        console.warn('[mermaid] 렌더링에 실패해 원문을 남깁니다.', error);
      }

      // 높이가 0 인 채로 끝났다면(부모 폭이 0 인 순간 등) 다음 기회에 다시 그립니다.
      for (const node of targets) {
        const svg = node.querySelector('svg');
        if (svg && svg.getBoundingClientRect().height > 0) {
          node.dataset.rendered = 'true';
          markWide(node);
        }
      }
    };

    const request = () => {
      queue = queue.then(draw, draw);
    };

    // 테마가 다르면 이미 그린 그림도 다시 그립니다. 숨은 영역은 원문으로만 되돌려 두고,
    // 보이게 될 때 지금 테마로 그립니다.
    document.addEventListener('themechange', () => {
      for (const node of nodes) markPending(node);
      request();
    });

    // 언어 토글: 새로 보이게 된 쪽의 아직 안 그린 그림을 그립니다.
    document.addEventListener('langchange', request);

    // 창 폭이 바뀌어 상자 폭이 달라지면 넘길지 여부만 다시 판단합니다.
    window.addEventListener('resize', () => {
      for (const node of nodes) if (node.dataset.rendered === 'true') markWide(node);
    });

    await draw();
  }
}
