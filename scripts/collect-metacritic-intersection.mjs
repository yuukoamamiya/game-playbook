import {readGames, writeGames} from './data-store.mjs';
import {getSources} from './media-sources.mjs';
import {fetchText} from './lib/fetch.mjs';
import {compareText, decodeHtml} from './lib/csv.mjs';

// TODO(data): move this platform table to data/metacritic-platforms.json once
// the data files are consolidated; keep it here for now to avoid a big diff.
const platforms = [
  {slug: 'pc', label: 'PC'},
  {slug: 'nintendo-switch', label: 'Nintendo Switch'},
  {slug: 'nintendo-switch-2', label: 'Nintendo Switch 2'},
  {slug: 'game-boy-advance', label: 'Game Boy Advance'},
  {slug: 'nintendo-ds', label: 'Nintendo DS'},
  {slug: '3ds', label: '3DS'},
  {slug: 'gamecube', label: 'GameCube'},
  {slug: 'wii', label: 'Wii'},
  {slug: 'wii-u', label: 'Wii U'},
];
// PlayStation 5 is deliberately not scanned (user does not own a Sony console),
// so records on platforms outside this list must survive a rescan untouched.
const scannedPlatforms = new Set(platforms.map((platform) => platform.label));

async function fetchPage(platform, page) {
  const url = `https://www.metacritic.com/browse/game/${platform.slug}/all/all-time/metascore/?page=${page}`;
  const html = await fetchText(url, {}, {proxy: true, timeoutMs: 45000});
  return {url, html};
}

function parseGames(html, platform, page) {
  const results = [];
  const cardPattern = /<a[^>]+href="\/game\/([^"/]+)\/"[^>]*>([\s\S]*?)<\/a>/g;
  for (const match of html.matchAll(cardPattern)) {
    const [, slug, card] = match;
    const titleMatch = card.match(/data-title="([^"]+)"/);
    const scoreMatch = card.match(/aria-label="Metascore\s+(\d+)\s+out of 100"/);
    const hasMustPlay = /alt="must-play"/i.test(card);
    if (!titleMatch || !scoreMatch || !hasMustPlay) continue;
    const releaseMatch = card.match(/<span>([A-Z][a-z]{2})\s+\d{1,2},\s+(\d{4})<\/span>/);
    results.push({
      slug,
      title: decodeHtml(titleMatch[1]),
      platform: platform.label,
      metacritic_score: Number(scoreMatch[1]),
      must_play: true,
      release_year: releaseMatch?.[2] ? Number(releaseMatch[2]) : null,
      genre: '',
      metacritic_url: `https://www.metacritic.com/game/${slug}/`,
      page,
    });
  }
  return results;
}

const existing = await readGames();
const existingByKey = new Map(existing.map((row) => [`${row.slug}::${row.platform}`, row]));
const existingByTitlePlatform = new Map(existing.map((row) => [`${row.title}::${row.platform}`, row]));
const collected = [];

for (const platform of platforms) {
  for (let page = 1; page <= 20; page += 1) {
    const {url, html} = await fetchPage(platform, page);
    const games = parseGames(html, platform, page);
    if (games.length === 0 && page > 1) break;
    collected.push(...games);
    console.log(`${platform.label} page ${page}: ${games.length} Must-Play games (${url})`);
  }
}

const unique = new Map(collected.map((game) => [`${game.platform}:${game.slug}`, game]));
const rows = [...unique.values()].map((game) => {
  const old = existingByKey.get(`${game.slug}::${game.platform}`)
    ?? existingByTitlePlatform.get(`${game.title}::${game.platform}`)
    ?? {};
  const page = game.page;
  const {page: _page, ...gameData} = game;
  const row = {
    ...old,
    ...gameData,
    genre: old.genre || '',
    sources: getSources(old),
    content_status: old.content_status || (getSources(old).length ? 'links-collected' : 'metacritic-must-play'),
    notes: old.notes || `Metacritic Must-Play；平台：${game.platform}；来源页第${page}页`,
  };
  delete row.page;
  return row;
});

// Code-point order keeps the JSON byte-identical between Windows and Linux.
const retained = existing.filter((row) => (
  !scannedPlatforms.has(row.platform)
  || (row.content_status === 'manually-added' && !unique.has(`${row.platform}:${row.slug}`))
));
rows.push(...retained);
rows.sort((left, right) => (
  compareText(left.platform, right.platform)
  || (right.metacritic_score ?? -1) - (left.metacritic_score ?? -1)
  || compareText(left.title, right.title)
));
await writeGames(rows);
console.log(`Wrote ${rows.length} Must-Play games to the JSON data layer`);
for (const platform of platforms) console.log(`${platform.label}: ${rows.filter((row) => row.platform === platform.label).length}`);
console.log(`Retained ${retained.length} records from unscanned platforms: ${[...new Set(retained.map((row) => row.platform))].join(', ') || '(none)'}`);
