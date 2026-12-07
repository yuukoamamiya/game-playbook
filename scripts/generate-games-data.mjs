import {access, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import {numberValue} from './data-store.mjs';
import {getSources, mediaLabels} from './media-sources.mjs';
import {readGameDocuments, translatedTabs} from './content-manifest.mjs';
import {pool} from './lib/concurrency.mjs';
import {compareText} from './lib/csv.mjs';
import {assignSeries} from './lib/game-series.mjs';
import {readWebpDimensions} from './lib/images.mjs';
import {buildRelatedContext, relatedGames} from './lib/related-games.mjs';
import {siteUrl, siteLanguage, siteTitle} from './lib/site.mjs';
// The merge implementation lives in src/lib so the site, sidebars and tests all
// share one definition. Node 22.6+ strips the type annotations on import.
import {mergeGames} from '../src/lib/mergeGames.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = resolve(root, 'data/metacritic-games.json');
const introsPath = resolve(root, 'data/game-intros.json');
const outputPath = resolve(root, 'src/generated/games.json');
const mediaLabelsPath = resolve(root, 'src/generated/media-labels.json');
const catalogPath = resolve(root, 'src/generated/catalog.json');
const versionsDir = resolve(root, 'src/generated/versions');
const seoDir = resolve(root, 'src/generated/seo');
const relatedDir = resolve(root, 'src/generated/related');
const imageDir = resolve(root, 'static/img/reviews-webp');

async function readTranslations() {
  const documents = await readGameDocuments();
  const translations = new Map();

  for (const document of documents) {
    const {frontmatter, slug} = document;
    const entries = translatedTabs(document);
    translations.set(slug, {
      title: frontmatter.display_title || frontmatter.title || '',
      hasTranslation: entries.length > 0,
    });
  }

  return translations;
}

async function readIntros() {
  try {
    const value = JSON.parse(await readFile(introsPath, 'utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`${introsPath} must contain a JSON object keyed by game slug`);
    }
    return value;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function fileExists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function uniqueMediaLabels(sources) {
  return [...new Set(sources.map((source) => mediaLabels[source.site] ?? source.site))];
}

// A single sentence that still reads naturally when the year, platforms or
// Metacritic score are missing. It only uses facts already in the main data.
function buildDescription(game) {
  const english = game.titleEn && game.titleEn !== game.title ? `（${game.titleEn}）` : '';
  const platformText = game.platforms.length ? `${game.platforms.join(' / ')} 平台` : '主机与 PC 平台';
  const yearPrefix = game.releaseYear ? `${game.releaseYear} 年 ` : '';
  let description = `《${game.title}》${english}是 ${yearPrefix}${platformText}的游戏`;
  if (game.score != null) description += `，Metacritic ${game.score} 分`;
  description += '。';

  const labels = uniqueMediaLabels(game.sources);
  if (labels.length === 0) {
    description += '本站整理了该作的版本、平台与 Metacritic 评分。';
  } else if (labels.length <= 3) {
    description += `本站收录 ${labels.join('、')} 的中文评测与专题译文。`;
  } else {
    description += `本站收录 ${labels.slice(0, 3).join('、')} 等 ${labels.length} 家媒体的中文评测与专题译文。`;
  }
  return description;
}

function buildTitle(game) {
  const english = game.titleEn && game.titleEn !== game.title ? `（${game.titleEn}）` : '';
  const label = `${game.title}${english}`;
  // Put a space before the Chinese intent word when the title ends in Latin
  // text, so "BALL x PIT 评测" does not run together.
  const spacer = /[A-Za-z0-9]$/.test(label) ? ' ' : '';
  const withEnglish = `${label}${spacer}评测与 Metacritic 评分`;
  // Very long English titles would push the useful part out of the SERP title,
  // so fall back to the Chinese title + intent wording.
  if (withEnglish.length <= 56) return withEnglish;
  const fallbackLabel = game.title;
  const fallbackSpacer = /[A-Za-z0-9]$/.test(fallbackLabel) ? ' ' : '';
  return `${fallbackLabel}${fallbackSpacer}评测与 Metacritic 评分`;
}

function buildSchema(game, {url, title, description}) {
  const citations = [...new Set(game.sources.map((source) => source.url).filter(Boolean))];
  const videoGame = {
    '@type': 'VideoGame',
    '@id': `${url}#videogame`,
    name: game.titleEn || game.title,
    alternateName: game.title,
    url,
    inLanguage: siteLanguage,
    gamePlatform: game.platforms,
    ...(game.releaseYear ? {datePublished: String(game.releaseYear)} : {}),
    ...(game.metacriticUrl ? {sameAs: [game.metacriticUrl]} : {}),
  };

  const page = {
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name: `${title} | ${siteTitle}`,
    description,
    inLanguage: siteLanguage,
    isPartOf: {'@type': 'WebSite', name: siteTitle, url: `${siteUrl}/`},
    publisher: {'@type': 'Organization', name: siteTitle, url: `${siteUrl}/`},
    mainEntity: {'@id': `${url}#videogame`},
    ...(citations.length ? {citation: citations} : {}),
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [page, videoGame],
  };
}

const rows = JSON.parse(await readFile(dataPath, 'utf8'));
const intros = await readIntros();
const translations = await readTranslations();
const games = rows
  // validate-games-data enforces a boolean, so no string fallback is needed.
  .filter((row) => row.must_play === true)
  .map((row) => {
    const pageSlug = row.page_slug || row.slug;
    const translation = translations.get(pageSlug);
    return {
      slug: pageSlug,
      sourceSlug: row.slug,
      title: translation?.title || row.title,
      versionTitle: row.title,
      platform: row.platform,
      genre: row.genre || '',
      score: numberValue(row.metacritic_score),
      releaseYear: numberValue(row.release_year),
      metacriticUrl: row.metacritic_url,
      sources: getSources(row).map((source) => ({
        ...source,
        score: numberValue(source.score),
        versionTitle: row.title,
      })),
      hasTranslation: Boolean(translation?.hasTranslation),
    };
  });

// Sort by score, then by the ASCII slug so the output is identical on every
// platform (localeCompare on CJK titles differs between Windows and Linux).
games.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || compareText(a.slug, b.slug));
// Only ship fields the front end reads. sourceSlug/versionTitle/genre and
// source kind/language stay in memory for the version table and related-game
// ranking, and are stripped from games.json.
const frontEndGames = games.map(
  ({sourceSlug: _sourceSlug, versionTitle: _versionTitle, genre: _genre, sources, ...game}) => ({
    ...game,
    sources: sources.map(({kind: _kind, language: _language, ...source}) => source),
  }),
);
await writeFile(outputPath, `${JSON.stringify(frontEndGames, null, 2)}\n`, 'utf8');

// Merge platform records once, then reuse the result for SEO metadata, the
// related-game list and the docs index. Only pages that actually have a
// document are included: the other page slugs are version aliases that never
// become public URLs.
const pages = mergeGames(games).filter((game) => translations.has(game.slug));
const pageEntries = [];

// 相关游戏需要的三组上下文都只算一次。
const genreBySlug = new Map();
for (const game of games) {
  if (game.genre && !genreBySlug.has(game.slug)) genreBySlug.set(game.slug, game.genre);
}
const relatedContext = buildRelatedContext(
  pages,
  assignSeries(pages.map((game) => ({slug: game.slug, title: game.versionTitle || game.title}))),
  genreBySlug,
);

// Per-page slices so the build plugins only load one page's data instead of
// the full catalog. Contract: src/generated/<kind>/<pageSlug>.json always
// contains a JSON array (or object for seo).
await Promise.all([versionsDir, seoDir, relatedDir].map(
  (directory) => rm(directory, {recursive: true, force: true}),
));
await Promise.all([versionsDir, seoDir, relatedDir].map(
  (directory) => mkdir(directory, {recursive: true}),
));

const versionsBySlug = new Map();
for (const game of games) {
  const versions = versionsBySlug.get(game.slug) ?? [];
  versions.push({
    sourceSlug: game.sourceSlug,
    versionTitle: game.versionTitle,
    platform: game.platform,
    score: game.score,
    releaseYear: game.releaseYear,
    metacriticUrl: game.metacriticUrl,
  });
  versionsBySlug.set(game.slug, versions);
}

await pool(pages, async (game) => {
  const heroPath = resolve(imageDir, `${game.slug}.webp`);
  const ogPath = resolve(root, 'static/img/og', `${game.slug}.webp`);
  const [hasOg, hasHero] = await Promise.all([fileExists(ogPath), fileExists(heroPath)]);
  const heroDims = hasHero ? await readWebpDimensions(heroPath) : null;
  const image = hasOg
    ? `/img/og/${game.slug}.webp`
    : hasHero ? `/img/reviews-webp/${game.slug}.webp` : null;
  const intro = typeof intros[game.slug] === 'string' ? intros[game.slug].trim() : '';
  // mergeGames() keeps the first record's versionTitle, and games.json is
  // sorted by score, so this is the highest-scoring version's English title.
  const titleEn = game.versionTitle || game.title;
  const url = `${siteUrl}/docs/games/${game.slug}/`;
  const title = buildTitle({...game, titleEn});
  const description = buildDescription({...game, titleEn});

  pageEntries.push({
    slug: game.slug,
    title: game.title,
    titleEn,
    year: game.releaseYear,
    score: game.score,
    platforms: game.platforms,
    description,
    intro,
  });

  await Promise.all([
    writeFile(
      resolve(seoDir, `${game.slug}.json`),
      `${JSON.stringify({
        title,
        description,
        intro,
        image,
        ...(hasOg ? {imageWidth: 1200, imageHeight: 630} : {}),
        ...(heroDims ? {heroWidth: heroDims.width, heroHeight: heroDims.height} : {}),
        schema: buildSchema({...game, titleEn}, {url, title, description}),
      }, null, 2)}\n`,
      'utf8',
    ),
    writeFile(
      resolve(relatedDir, `${game.slug}.json`),
      `${JSON.stringify(relatedGames(game, pages, relatedContext), null, 2)}\n`,
      'utf8',
    ),
  ]);
}, {concurrency: 16});

const versionEntries = [...versionsBySlug.entries()].filter(([slug]) => translations.has(slug));
await pool(versionEntries, async ([slug, versions]) => {
  await writeFile(
    resolve(versionsDir, `${slug}.json`),
    `${JSON.stringify(versions, null, 2)}\n`,
    'utf8',
  );
}, {concurrency: 16});

pageEntries.sort((a, b) => (
  (b.year ?? 0) - (a.year ?? 0)
  || (b.score ?? -1) - (a.score ?? -1)
  || compareText(a.slug, b.slug)
));
await writeFile(catalogPath, `${JSON.stringify(pageEntries, null, 2)}\n`, 'utf8');

const mediaKeys = new Set([
  ...Object.keys(mediaLabels),
  ...games.flatMap((game) => game.sources.flatMap((source) => (
    [source.site, source.filter_group].filter(Boolean)
  ))),
]);
const labels = Object.fromEntries(
  [...mediaKeys].sort().map((key) => [key, mediaLabels[key] ?? key]),
);
await writeFile(mediaLabelsPath, `${JSON.stringify(labels, null, 2)}\n`, 'utf8');
