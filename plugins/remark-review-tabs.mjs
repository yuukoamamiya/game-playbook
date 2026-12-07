import {hasTranslationContent} from '../scripts/content-manifest.mjs';

function extractText(node) {
  if (!node) return '';
  if (typeof node.value === 'string') return node.value;
  if (!Array.isArray(node.children)) return '';
  const separator = node.type === 'root' || node.type === 'mdxJsxFlowElement' ? '\n' : '';
  return node.children.map(extractText).join(separator);
}

function tabContent(node, rawSource) {
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  if (typeof rawSource === 'string' && start != null && end != null) {
    return rawSource
      .slice(start, end)
      .replace(/^<ReviewTab\b[^>]*>/, '')
      .replace(/<\/ReviewTab>\s*$/, '');
  }
  return extractText(node);
}

export function filterReviewTabs(tree, file) {
  const rawSource = file?.value != null ? String(file.value) : null;
  const walk = (node) => {
    if (node.type === 'mdxJsxFlowElement' && node.name === 'ReviewTabs' && Array.isArray(node.children)) {
      node.children = node.children.filter((child) => {
        if (child.type !== 'mdxJsxFlowElement' || child.name !== 'ReviewTab') return true;
        return hasTranslationContent(tabContent(child, rawSource));
      });
    }
    node.children?.forEach(walk);
  };
  walk(tree);
}

export default function remarkReviewTabs() {
  return (tree, file) => {
    filterReviewTabs(tree, file);
  };
}
