import {readFile} from 'node:fs/promises';
import {basename, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const relatedDirectory = resolve(projectRoot, 'src/generated/related');

const cache = new Map();

function text(value) {
  return {type: 'text', value: String(value)};
}

function fileSlug(file) {
  const frontmatterSlug = file.data?.frontMatter?.slug;
  if (typeof frontmatterSlug === 'string' && frontmatterSlug) return frontmatterSlug;
  const path = file.path ?? file.history?.[0];
  if (!path) return null;
  return basename(path).replace(/\.mdx?$/, '');
}

async function loadRelated(slug) {
  if (cache.has(slug)) return cache.get(slug);
  try {
    const value = JSON.parse(await readFile(resolve(relatedDirectory, `${slug}.json`), 'utf8'));
    cache.set(slug, Array.isArray(value) ? value : []);
    return Array.isArray(value) ? value : [];
  } catch (error) {
    if (error.code === 'ENOENT') {
      cache.set(slug, []);
      return [];
    }
    throw error;
  }
}

function relatedNodes(records) {
  if (records.length === 0) return [];
  return [
    {type: 'heading', depth: 2, children: [text('相关游戏')]},
    {
      type: 'list',
      ordered: false,
      spread: false,
      children: records.map((record) => ({
        type: 'listItem',
        spread: false,
        children: [{
          type: 'paragraph',
          children: [
            {
              type: 'link',
              url: `/docs/games/${record.slug}/`,
              title: null,
              children: [text(record.title)],
            },
            text(` · Metacritic ${record.score ?? '—'} · ${record.year ?? '年份待补'}`),
          ],
        }],
      })),
    },
  ];
}

export default function remarkRelatedGames() {
  return async (tree, file) => {
    const slug = fileSlug(file);
    if (!slug || slug.startsWith('_') || slug === 'index') return;
    const related = await loadRelated(slug);
    tree.children.push(...relatedNodes(related));
  };
}
