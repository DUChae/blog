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

/**
 * 본문 안의 h1 을 h2 로 내립니다. 글 제목이 이미 h1 이라, 본문 첫 줄의 `# 제목` 이
 * 그대로 나오면 한 페이지에 h1 이 둘이 됩니다. 원문(Obsidian 동기화)은 건드리지 않습니다.
 */
export function rehypeDemoteH1() {
  return (tree) => {
    walk(tree, (node) => {
      if (node.type === 'element' && node.tagName === 'h1') node.tagName = 'h2';
    });
  };
}

/** 본문 이미지는 화면에 가까워질 때 받습니다. */
export function rehypeLazyImages() {
  return (tree) => {
    walk(tree, (node) => {
      if (node.type !== 'element' || node.tagName !== 'img') return;
      node.properties ??= {};
      node.properties.loading ??= 'lazy';
      node.properties.decoding ??= 'async';
    });
  };
}
