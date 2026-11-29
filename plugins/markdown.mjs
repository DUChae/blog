/**
 * Astro 마크다운 파이프라인에서 쓰는 작은 플러그인 모음입니다.
 * 외부 패키지 없이 필요한 두 가지만 직접 구현했습니다.
 */

const MERMAID_RENDER_HINT =
  '\n\n<!-- mermaid: 브라우저에서 렌더링됩니다 -->';

/** ```mermaid 코드 블록을 <div class="mermaid"> 로 바꿔 Shiki 하이라이트를 건너뜁니다. */
export function remarkMermaid() {
  return (tree) => {
    walk(tree, (node) => {
      if (node.type !== 'code' || node.lang !== 'mermaid') return;
      const source = String(node.value ?? '').trim();
      if (!source) return;
      node.type = 'html';
      node.value = `<div class="mermaid">${source}</div>${MERMAID_RENDER_HINT}`;
      delete node.lang;
    });
  };
}

/** 넓은 표가 모바일에서 가로 스크롤되도록 <div class="table-wrap"> 으로 감쌉니다. */
export function rehypeTableWrap() {
  return (tree) => {
    wrapChildren(tree);
  };
}

function walk(node, visit) {
  visit(node);
  if (Array.isArray(node.children)) {
    for (const child of node.children) walk(child, visit);
  }
}

function wrapChildren(node) {
  if (!Array.isArray(node.children)) return;
  for (let i = 0; i < node.children.length; i += 1) {
    const child = node.children[i];
    if (child.type === 'element' && child.tagName === 'table') {
      node.children[i] = {
        type: 'element',
        tagName: 'div',
        properties: { className: ['table-wrap'] },
        children: [child],
      };
      continue;
    }
    wrapChildren(child);
  }
}
