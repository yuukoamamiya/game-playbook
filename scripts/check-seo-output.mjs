import {readdir, readFile} from 'node:fs/promises';
import {resolve} from 'node:path';

import {root} from './data-store.mjs';

const buildPath = resolve(root, 'build');
const gamesPath = resolve(buildPath, 'docs/games');
const llmsPath = resolve(buildPath, 'llms.txt');
const catalogPath = resolve(root, 'src/generated/catalog.json');

function attributes(tag) {
  const body = tag.slice(1, -1).replace(/^[a-zA-Z0-9-]+/, '');
  const result = {};
  for (const match of body.matchAll(
    /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:=("([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,
  )) {
    result[match[1].toLowerCase()] = match[3] ?? match[4] ?? match[5] ?? '';
  }
  return result;
}

function metaContent(html, key, value) {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    if (attrs[key] === value) return attrs.content ?? '';
  }
  return null;
}

function jsonLdBlocks(html) {
  const blocks = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = attributes(`<script ${match[1]}>`);
    if (attrs.type === 'application/ld+json') blocks.push(match[2]);
  }
  return blocks;
}

function collectJsonLdTypes(node, types = new Set()) {
  if (!node || typeof node !== 'object') return types;
  if (Array.isArray(node)) {
    node.forEach((item) => collectJsonLdTypes(item, types));
    return types;
  }
  if (typeof node['@type'] === 'string') types.add(node['@type']);
  else if (Array.isArray(node['@type'])) {
    node['@type'].forEach((type) => {
      if (typeof type === 'string') types.add(type);
    });
  }
  if (Array.isArray(node['@graph'])) collectJsonLdTypes(node['@graph'], types);
  return types;
}

function parseJsonLdTypes(html, label, errors) {
  const types = new Set();
  const blocks = jsonLdBlocks(html);
  for (const [index, block] of blocks.entries()) {
    try {
      const parsed = JSON.parse(block);
      collectJsonLdTypes(parsed, types);
    } catch (error) {
      errors.push(`${label}: invalid JSON-LD block #${index + 1} (${error.message})`);
    }
  }
  return types;
}

function findHeroImageAttrs(html) {
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    if (attrs.alt?.includes('游戏头图') || attrs.src?.includes('/img/reviews-webp/')) {
      return attrs;
    }
  }
  return null;
}

const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
if (!Array.isArray(catalog)) {
  throw new Error(`Cannot read array from ${catalogPath}. Run npm run generate-data first.`);
}

let gameDirectories;
try {
  gameDirectories = (await readdir(gamesPath, {withFileTypes: true}))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
} catch (error) {
  throw new Error(`Cannot read ${gamesPath}. Run npm run build first.`, {cause: error});
}

const errors = [];
if (gameDirectories.length !== catalog.length) {
  errors.push(`built ${gameDirectories.length} game pages, expected ${catalog.length} from catalog.json`);
}

let truncated = false;
for (const slug of gameDirectories) {
  const file = resolve(gamesPath, slug, 'index.html');
  let html;
  try {
    html = await readFile(file, 'utf8');
  } catch {
    errors.push(`${slug}: missing index.html`);
    continue;
  }

  const title = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim();
  if (!title) errors.push(`${slug}: missing <title>`);
  else if (!title.includes('Playbook')) errors.push(`${slug}: title has no site name`);

  const description = metaContent(html, 'name', 'description');
  if (!description) errors.push(`${slug}: missing meta description`);
  else if (description.endsWith('游戏头图')) errors.push(`${slug}: description is still the image alt`);
  else if (description.length < 40) errors.push(`${slug}: description is too short`);

  const ogImage = metaContent(html, 'property', 'og:image');
  if (!ogImage) errors.push(`${slug}: missing og:image`);
  else if (!ogImage.includes('/img/og/') && !ogImage.includes('/img/reviews-webp/')) {
    errors.push(`${slug}: og:image is not a generated social image`);
  }

  const canonical = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map((match) => attributes(match[0]))
    .find((attrs) => attrs.rel === 'canonical');
  if (!canonical?.href) errors.push(`${slug}: missing canonical link`);

  const h1Count = (html.match(/<h1\b/gi) ?? []).length;
  if (h1Count !== 1) errors.push(`${slug}: expected one h1, found ${h1Count}`);

  const heroAttrs = findHeroImageAttrs(html);
  if (!heroAttrs) errors.push(`${slug}: missing hero <img>`);
  else if (!heroAttrs.width || !heroAttrs.height) {
    errors.push(`${slug}: hero <img> is missing width/height attributes`);
  }

  const schemaTypes = parseJsonLdTypes(html, slug, errors);
  if (!schemaTypes.has('VideoGame')) errors.push(`${slug}: JSON-LD has no VideoGame`);
  if (!schemaTypes.has('WebPage')) errors.push(`${slug}: JSON-LD has no WebPage`);

  if (errors.length >= 25) {
    truncated = true;
    break;
  }
}

if (truncated) {
  errors.push('... truncated after 25 page errors');
}

// Check home page, docs index, llms.txt, sitemap.xml and robots.txt.
try {
  const homeHtml = await readFile(resolve(buildPath, 'index.html'), 'utf8');
  if (!/<title\b[^>]*>[\s\S]*?<\/title>/i.test(homeHtml)) errors.push('index.html: missing <title>');
  if (!metaContent(homeHtml, 'name', 'description')) errors.push('index.html: missing meta description');
  const homeTypes = parseJsonLdTypes(homeHtml, 'index.html', errors);
  if (!homeTypes.has('WebSite')) errors.push('index.html: JSON-LD has no WebSite');
  if (!homeTypes.has('ItemList')) errors.push('index.html: JSON-LD has no ItemList');
} catch {
  errors.push('index.html: missing from build output');
}

try {
  const docsIndexHtml = await readFile(resolve(gamesPath, 'index.html'), 'utf8');
  if (!/<title\b[^>]*>[\s\S]*?<\/title>/i.test(docsIndexHtml)) errors.push('docs/games/index.html: missing <title>');
  if ((docsIndexHtml.match(/<h1\b/gi) ?? []).length !== 1) errors.push('docs/games/index.html: expected one h1');
} catch {
  errors.push('docs/games/index.html: missing from build output');
}

for (const asset of ['sitemap.xml', 'robots.txt']) {
  try {
    const content = await readFile(resolve(buildPath, asset), 'utf8');
    if (!content.trim()) errors.push(`${asset}: empty in build output`);
  } catch {
    errors.push(`${asset}: missing from build output`);
  }
}

try {
  const llms = await readFile(llmsPath, 'utf8');
  const entries = llms.split('\n').filter((line) => line.startsWith('- [')).length;
  if (entries !== catalog.length) {
    errors.push(`llms.txt: ${entries} game entries, expected ${catalog.length}`);
  }
} catch {
  errors.push('llms.txt: missing from build output');
}

if (errors.length) {
  console.error(`SEO output check failed:\n${errors.map((error) => `- ${error}`).join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`SEO output check passed for ${gameDirectories.length} game pages.`);
}
