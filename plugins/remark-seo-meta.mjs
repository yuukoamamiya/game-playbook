import {readFile} from 'node:fs/promises';
import {basename, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import {siteTitle, siteUrl} from '../scripts/lib/site.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seoDirectory = resolve(projectRoot, 'src/generated/seo');

function text(value) {
  return {type: 'text', value: String(value)};
}

function attribute(name, value) {
  return {type: 'mdxJsxAttribute', name, value: String(value)};
}

function element(name, attributes = [], children = []) {
  return {type: 'mdxJsxFlowElement', name, attributes, children};
}

function fileSlug(file) {
  const frontmatterSlug = file.data?.frontMatter?.slug;
  if (typeof frontmatterSlug === 'string' && frontmatterSlug) return frontmatterSlug;
  const path = file.path ?? file.history?.[0];
  if (!path) return null;
  return basename(path).replace(/\.mdx?$/, '');
}

async function loadSeo(slug) {
  const file = resolve(seoDirectory, `${slug}.json`);
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function setHeroDimensions(tree, seo) {
  if (!seo.heroWidth || !seo.heroHeight) return;
  const walk = (node) => {
    if (node.type === 'image' && (
      (typeof node.alt === 'string' && node.alt.includes('游戏头图'))
      || (typeof node.url === 'string' && node.url.includes('/img/reviews-webp/'))
    )) {
      node.data = {
        ...node.data,
        hProperties: {
          ...node.data?.hProperties,
          width: seo.heroWidth,
          height: seo.heroHeight,
        },
      };
      return true;
    }
    return Boolean(node.children?.some(walk));
  };
  walk(tree);
}

function insertIntro(tree, intro) {
  if (!intro) return;
  const paragraph = {type: 'paragraph', children: [text(intro)]};
  const imageIndex = tree.children.findIndex((child) => (
    child.type === 'paragraph'
    && child.children?.some((node) => node.type === 'image')
  ));
  const headingIndex = tree.children.findIndex((child) => (
    child.type === 'heading' && child.depth === 1
  ));
  const insertAt = imageIndex >= 0 ? imageIndex + 1 : headingIndex >= 0 ? headingIndex + 1 : 0;
  tree.children.splice(insertAt, 0, paragraph);
}

export default function remarkSeoMeta() {
  return async (tree, file) => {
    const slug = fileSlug(file);
    // Partials (`_template.mdx`), the docs index and non-game docs have no SEO
    // payload; they keep the frontmatter-based metadata from Docusaurus.
    if (!slug || slug.startsWith('_') || slug === 'index') return;

    const seo = await loadSeo(slug);
    if (!seo) {
      const isGamePage = tree.children.some((child) => (
        child.type === 'mdxJsxFlowElement' && child.name === 'ReviewTabs'
      ));
      if (isGamePage) {
        throw new Error(
          `SEO data is missing for "${slug}". Run npm run generate-data before building.`,
        );
      }
      return;
    }

    const image = seo.image ? `${siteUrl}${seo.image}` : '';
    const jsonLd = encodeURIComponent(JSON.stringify(seo.schema));
    tree.children.unshift(element('SeoMeta', [
      attribute('title', seo.title),
      attribute('siteTitle', siteTitle),
      attribute('description', seo.description),
      ...(image ? [attribute('image', image)] : []),
      ...(seo.imageWidth ? [attribute('imageWidth', seo.imageWidth)] : []),
      ...(seo.imageHeight ? [attribute('imageHeight', seo.imageHeight)] : []),
      attribute('jsonLd', jsonLd),
    ]));

    setHeroDimensions(tree, seo);
    insertIntro(tree, seo.intro);
  };
}
