import {access, readFile} from 'node:fs/promises';
import {basename, resolve} from 'node:path';

import {readGames, root} from './data-store.mjs';
import {mediaLabels, sourceKey} from './media-sources.mjs';
import {docsPath, imagePath, readGameDocuments} from './content-manifest.mjs';
import {validatePageAliases} from './lib/page-aliases.mjs';

const required = [
  'slug', 'title', 'platform', 'metacritic_score', 'must_play', 'release_year',
  'genre', 'metacritic_url', 'sources', 'content_status', 'notes',
];
const allowedKinds = new Set(['review', 'essay', 'feature', 'score']);
const allowedStatuses = new Set([
  'links-collected', 'manually-added', 'metacritic-filtered', 'metacritic-must-play',
]);
const allowedTopFields = new Set([
  'slug', 'title', 'platform', 'metacritic_score', 'must_play', 'release_year',
  'genre', 'metacritic_url', 'sources', 'content_status', 'notes', 'page_slug',
]);
const allowedSourceFields = new Set([
  'site', 'kind', 'language', 'score', 'url', 'filter_group',
]);
// The Metacritic platform names currently used by data/metacritic-games.json.
// Keep this list in sync with the distinct platform values in the data file;
// its purpose is to catch typos, not to reject future platforms silently.
const allowedPlatforms = new Set([
  '3DS', 'Game Boy Advance', 'GameCube', 'Nintendo DS', 'Nintendo Switch',
  'Nintendo Switch 2', 'PC', 'PlayStation 4', 'PlayStation 5', 'Wii', 'Wii U',
  'Xbox One', 'Xbox Series X',
]);
const allowedFrontmatterFields = new Set([
  'title', 'display_title', 'slug', 'translation_status', 'source_file',
  'sidebar_label', 'description',
]);
const games = await readGames();
const documents = await readGameDocuments();
const documentSlugs = new Set(documents.map((document) => document.slug));
const records = new Set();
const errors = [];
const warnings = [];
const rowsBySlug = new Map();
const urlSites = new Map();

function error(message) {
  errors.push(message);
}

function warning(message) {
  warnings.push(message);
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function checkNumber(value, label, {min, max, integer = false} = {}) {
  if (value === null) return;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    error(`${label} must be a finite number or null`);
    return;
  }
  if (integer && !Number.isInteger(value)) error(`${label} must be an integer`);
  if (value < min || value > max) error(`${label} must be between ${min} and ${max}`);
}

for (const [index, game] of games.entries()) {
  const row = index + 1;
  for (const field of required) if (!(field in game)) error(`row ${row}: missing ${field}`);
  for (const field of Object.keys(game)) {
    if (!allowedTopFields.has(field)) error(`row ${row}: unknown field ${field}`);
  }

  if (typeof game.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(game.slug)) {
    error(`row ${row}: invalid slug`);
  }
  for (const field of ['title', 'platform', 'genre', 'content_status', 'notes']) {
    if (typeof game[field] !== 'string') error(`row ${row}: ${field} must be a string`);
  }
  if (typeof game.platform === 'string' && !allowedPlatforms.has(game.platform)) {
    error(`row ${row}: unknown platform ${game.platform}`);
  }
  if (game.page_slug !== undefined && (
    typeof game.page_slug !== 'string'
    || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(game.page_slug)
  )) error(`row ${row}: invalid page_slug`);
  const recordKey = `${game.slug}::${game.platform}`;
  if (records.has(recordKey)) error(`row ${row}: duplicate game/platform ${recordKey}`);
  records.add(recordKey);
  const pageSlug = game.page_slug || game.slug;
  if (rowsBySlug.has(pageSlug)) rowsBySlug.get(pageSlug).push(game);
  else rowsBySlug.set(pageSlug, [game]);

  if (typeof game.must_play !== 'boolean') error(`row ${row}: must_play must be boolean`);
  if (!allowedStatuses.has(game.content_status)) {
    error(`row ${row}: unknown content_status ${game.content_status}`);
  }
  checkNumber(game.metacritic_score, `row ${row}: metacritic_score`, {min: 0, max: 100, integer: true});
  checkNumber(game.release_year, `row ${row}: release_year`, {min: 1970, max: 2100, integer: true});

  if (game.metacritic_url && !isHttpUrl(game.metacritic_url)) {
    error(`row ${row}: invalid metacritic_url`);
  }
  if (!game.metacritic_url && game.content_status !== 'manually-added') {
    error(`row ${row}: missing metacritic_url outside manually-added exception`);
  }
  if (!Array.isArray(game.sources)) {
    error(`row ${row}: sources must be an array`);
    continue;
  }

  const rowSources = new Set();
  for (const [sourceIndex, source] of game.sources.entries()) {
    const prefix = `row ${row} source ${sourceIndex + 1}`;
    for (const field of Object.keys(source ?? {})) {
      if (!allowedSourceFields.has(field)) error(`${prefix}: unknown field ${field}`);
    }
    for (const field of ['site', 'kind', 'language', 'url']) {
      if (typeof source?.[field] !== 'string' || !source[field].trim()) {
        error(`${prefix}: missing ${field}`);
      }
    }
    if (source?.site && source.site !== source.site.trim().toLowerCase()) {
      error(`${prefix}: site must be lowercase and trimmed`);
    }
    if (source?.kind && !allowedKinds.has(source.kind)) error(`${prefix}: unknown kind ${source.kind}`);
    if (source?.site && !(source.site in mediaLabels)) {
      error(`${prefix}: site ${source.site} has no entry in mediaLabels`);
    }
    if (source?.filter_group !== undefined) {
      if (typeof source.filter_group !== 'string' || !source.filter_group.trim()) {
        error(`${prefix}: filter_group must be a non-empty string when present`);
      } else if (!(source.filter_group in mediaLabels)) {
        error(`${prefix}: filter_group ${source.filter_group} has no entry in mediaLabels`);
      }
    }
    if (source?.url && !isHttpUrl(source.url)) error(`${prefix}: invalid URL`);
    if (source?.url && source?.site) {
      const sites = urlSites.get(source.url) ?? new Set();
      sites.add(source.site);
      urlSites.set(source.url, sites);
    }
    checkNumber(source?.score, `${prefix}: score`, {min: 0, max: 10});
    const key = sourceKey(source ?? {});
    if (rowSources.has(key)) error(`${prefix}: duplicate source ${key}`);
    rowSources.add(key);
  }
}

for (const [url, sites] of urlSites) {
  if (sites.size > 1) warning(`URL used by multiple sites (${[...sites].join(', ')}): ${url}`);
}

// A page_slug destination must resolve directly to a document. The document
// can intentionally represent a version-only page with no same-slug record.
for (const message of validatePageAliases(games, documentSlugs)) error(message);

const expectedDocs = new Set([...rowsBySlug.keys()]);
const seenDocs = new Set();
for (const document of documents) {
  const fileSlug = basename(document.file).replace(/\.mdx?$/, '');
  const {frontmatter, slug, tabs, source} = document;
  if (seenDocs.has(slug)) error(`${document.file}: duplicate document slug ${slug}`);
  seenDocs.add(slug);
  if (!rowsBySlug.has(slug)) error(`${document.file}: no matching game record for page ${slug}`);
  if (fileSlug !== slug) error(`${document.file}: filename slug does not match frontmatter slug ${slug}`);
  if (typeof frontmatter.title !== 'string' || !frontmatter.title.trim()) {
    error(`${document.file}: missing title in frontmatter`);
  }
  for (const field of Object.keys(frontmatter)) {
    if (!allowedFrontmatterFields.has(field)) {
      warning(`${document.file}: unexpected frontmatter field ${field}`);
    }
  }
  if (frontmatter.translation_status !== 'translated') {
    warning(`${document.file}: translation_status is ${frontmatter.translation_status ?? '(missing)'}`);
  }

  const sourceFile = frontmatter.source_file;
  if (typeof sourceFile !== 'string' || !sourceFile.trim()) {
    warning(`${document.file}: missing source_file in frontmatter`);
  } else {
    try { await access(resolve(root, sourceFile)); }
    catch { error(`${document.file}: source_file does not exist: ${sourceFile}`); }
  }

  const imageRef = `/img/reviews-webp/${slug}.webp`;
  if (!source.includes(imageRef)) error(`${document.file}: missing page image ${imageRef}`);
  try { await access(resolve(imagePath, `${slug}.webp`)); }
  catch { error(`${document.file}: image file does not exist for ${slug}`); }

  for (const match of source.matchAll(/<ReviewImage\b[^>]*src\s*=\s*(?:"([^"]+)"|'([^']+)')/g)) {
    const src = match[1] ?? match[2];
    if (!src.startsWith('/img/reviews-gs/')) {
      error(`${document.file}: ReviewImage src must point to /img/reviews-gs/: ${src}`);
      continue;
    }
    const rel = src.slice('/img/reviews-gs/'.length);
    const slash = rel.indexOf('/');
    if (slash <= 0 || slash === rel.length - 1) {
      error(`${document.file}: invalid ReviewImage src path: ${src}`);
      continue;
    }
    const imgSlug = rel.slice(0, slash);
    const imgFile = rel.slice(slash + 1);
    const enImgPath = resolve(root, 'content/reviews/en', imgSlug, 'images', imgFile);
    try { await access(enImgPath); }
    catch { error(`${document.file}: ReviewImage source does not exist: ${src}`); }
  }

  const knownSites = new Set((rowsBySlug.get(slug) ?? []).flatMap((game) => (
    game.sources.map((item) => item.site)
  )));
  const openingTabs = source.match(/<ReviewTab\b[^>]*>/g)?.length ?? 0;
  const closingTabs = source.match(/<\/ReviewTab>/g)?.length ?? 0;
  if (openingTabs !== closingTabs) error(`${document.file}: unbalanced ReviewTab tags`);
  const wrapperSlugs = [...source.matchAll(/<ReviewTabs\b[^>]*slug\s*=\s*(?:"([^"]+)"|'([^']+)')/g)]
    .map((match) => match[1] ?? match[2]);
  if (!wrapperSlugs.length) error(`${document.file}: missing ReviewTabs wrapper`);
  if (wrapperSlugs.some((wrapperSlug) => wrapperSlug !== slug)) {
    error(`${document.file}: ReviewTabs slug does not match ${slug}`);
  }
  const tabIds = new Set();
  for (const [tabIndex, tab] of tabs.entries()) {
    const prefix = `${document.file} tab ${tabIndex + 1}`;
    if (!tab.site) error(`${prefix}: missing site`);
    if (!tab.label) error(`${prefix}: missing label`);
    if (!tab.id) error(`${prefix}: missing id`);
    if (tabIds.has(tab.id)) error(`${prefix}: duplicate id ${tab.id}`);
    tabIds.add(tab.id);
    if (tab.site && !knownSites.has(tab.site)) error(`${prefix}: site ${tab.site} has no source`);
  }
  if (!tabs.length) error(`${document.file}: no ReviewTab entries`);
}

for (const slug of expectedDocs) {
  if (!seenDocs.has(slug)) error(`${slug}: missing document in ${docsPath}`);
}

// Editorial intros live outside the main data file because they are prose, not
// game facts. Validate their keys so typos cannot silently create orphaned
// content that never reaches a page.
try {
  const intros = JSON.parse(await readFile(resolve(root, 'data/game-intros.json'), 'utf8'));
  if (!intros || typeof intros !== 'object' || Array.isArray(intros)) {
    error('data/game-intros.json must contain a JSON object keyed by game slug');
  } else {
    for (const [slug, intro] of Object.entries(intros)) {
      if (!rowsBySlug.has(slug)) error(`game-intros: ${slug} has no game record`);
      else if (!documentSlugs.has(slug)) error(`game-intros: ${slug} has no document`);
      if (typeof intro !== 'string' || !intro.trim()) {
        error(`game-intros: ${slug} must be a non-empty string`);
      } else if (intro.trim().length > 320) {
        warning(`game-intros: ${slug} is longer than 320 characters`);
      }
    }
  }
} catch (cause) {
  if (cause.code !== 'ENOENT') throw cause;
}

// Confirmed links feed add-confirmed-links.mjs. Validate its schema and keys
// so typos fail early instead of being skipped or rejected during a write pass.
try {
  const confirmed = JSON.parse(await readFile(resolve(root, 'data/confirmed-links.json'), 'utf8'));
  if (!Array.isArray(confirmed)) {
    error('data/confirmed-links.json must contain a JSON array');
  } else {
    const knownRecordSlugs = new Set(games.map((game) => game.slug));
    for (const [entryIndex, entry] of confirmed.entries()) {
      const prefix = `confirmed-links entry ${entryIndex + 1}`;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        error(`${prefix}: must be an object`);
        continue;
      }
      for (const field of ['slug', 'site', 'url']) {
        if (typeof entry[field] !== 'string' || !entry[field].trim()) {
          error(`${prefix}: missing ${field}`);
        }
      }
      if (typeof entry.slug === 'string' && entry.slug && !knownRecordSlugs.has(entry.slug)) {
        error(`${prefix}: unknown slug ${entry.slug}`);
      }
      if (typeof entry.site === 'string' && entry.site && !(entry.site in mediaLabels)) {
        error(`${prefix}: site ${entry.site} has no entry in mediaLabels`);
      }
      if (typeof entry.url === 'string' && entry.url && !isHttpUrl(entry.url)) {
        error(`${prefix}: invalid URL`);
      }
      if (entry.kind !== undefined && !allowedKinds.has(entry.kind)) {
        error(`${prefix}: unknown kind ${entry.kind}`);
      }
      if (entry.filter_group !== undefined) {
        if (typeof entry.filter_group !== 'string' || !entry.filter_group.trim()) {
          error(`${prefix}: filter_group must be a non-empty string when present`);
        } else if (!(entry.filter_group in mediaLabels)) {
          error(`${prefix}: filter_group ${entry.filter_group} has no entry in mediaLabels`);
        }
      }
    }
  }
} catch (cause) {
  if (cause.code !== 'ENOENT') throw cause;
}

if (errors.length) {
  console.error(errors.join('\n'));
  if (warnings.length) console.error(`\nWarnings:\n${warnings.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`Validated ${games.length} game records and ${documents.length} game documents.`);
  if (warnings.length) console.warn(`Warnings:\n${warnings.join('\n')}`);
}
