import {readdir, readFile} from 'node:fs/promises';
import {resolve} from 'node:path';

import {root} from './data-store.mjs';

const buildPath = resolve(root, 'build');
const gamesPath = resolve(buildPath, 'docs/games');
const llmsPath = resolve(buildPath, 'llms.txt');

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
if (gameDirectories.length < 200) {
  errors.push(`only ${gameDirectories.length} game pages were built`);
}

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

  const schema = jsonLdBlocks(html).join('\n');
  if (!schema.includes('"VideoGame"')) errors.push(`${slug}: JSON-LD has no VideoGame`);
  if (!schema.includes('"WebPage"')) errors.push(`${slug}: JSON-LD has no WebPage`);

  if (errors.length >= 25) break;
}

try {
  const llms = await readFile(llmsPath, 'utf8');
  const entries = llms.split('\n').filter((line) => line.startsWith('- [')).length;
  if (entries < 200) errors.push(`llms.txt: only ${entries} game entries`);
} catch {
  errors.push('llms.txt: missing from build output');
}

if (errors.length) {
  console.error(`SEO output check failed:\n${errors.map((error) => `- ${error}`).join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`SEO output check passed for ${gameDirectories.length} game pages.`);
}
