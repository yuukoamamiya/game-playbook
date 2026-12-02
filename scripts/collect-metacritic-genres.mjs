// 从 Metacritic 游戏详情页的 JSON-LD 里补全主数据的 genre 字段。
//
// genre 只用于生成「相关游戏」时的同类型排序（见 generate-games-data.mjs），
// 前台不展示。Metacritic 给的是单个粗粒度标签，例如：
//   The Legend of Zelda: Breath of the Wild → "Open-World Action"
//   Baldur's Gate 3                          → "Western RPG"
//   Hades                                    → "Action RPG"
//
// 用法：
//   node scripts/collect-metacritic-genres.mjs [--dry-run] [--force] [--slug=a,b] [--concurrency=3]
//
// 默认只处理 genre 为空且带 metacritic_url 的记录；--force 重新抓已经填过的。
// 需要本地代理（v2rayN），地址读 GAME_PLAYBOOK_HTTP_PROXY / HTTP_PROXY，
// 缺省 http://127.0.0.1:10809。

import {flagList, hasFlag} from './lib/args.mjs';
import {parseConcurrency, pool} from './lib/concurrency.mjs';
import {fetchText} from './lib/fetch.mjs';
import {readGames, writeGames} from './data-store.mjs';

const argv = process.argv.slice(2);
const dryRun = hasFlag(argv, 'dry-run');
const force = hasFlag(argv, 'force');
const onlySlugs = new Set(flagList(argv, 'slug'));
const concurrency = parseConcurrency(argv, 3);

function jsonLdObjects(html) {
  const objects = [];
  const pattern = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(pattern)) {
    try {
      const value = JSON.parse(match[1]);
      objects.push(...(Array.isArray(value) ? value : [value]));
    } catch {
      // Metacritic 偶尔输出带注释的块，跳过而不是让整个采集失败。
    }
  }
  return objects;
}

/** 从详情页 HTML 里取出 Metacritic 的 genre 字符串。 */
export function parseMetacriticGenre(html) {
  const game = jsonLdObjects(html).find((object) => {
    const type = object?.['@type'];
    return type === 'VideoGame' || (Array.isArray(type) && type.includes('VideoGame'));
  });
  const genre = game?.genre;
  const value = Array.isArray(genre) ? genre.join(', ') : genre;
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

const rows = await readGames();
const targets = rows.filter((row) => (
  row.metacritic_url
  && (force || !row.genre)
  && (onlySlugs.size === 0 || onlySlugs.has(row.slug))
));

if (!targets.length) {
  console.log('没有需要补 genre 的记录（用 --force 可重新抓取）');
  process.exit(0);
}

console.log(`抓取 ${targets.length} 个 Metacritic 页面的 genre（并发 ${concurrency}${dryRun ? '，dry-run' : ''}）`);

const failures = [];
let filled = 0;

await pool(targets, async (row) => {
  try {
    const html = await fetchText(row.metacritic_url, {}, {proxy: true, timeoutMs: 45000});
    const genre = parseMetacriticGenre(html);
    if (!genre) {
      failures.push(`${row.slug}: JSON-LD 里没有 genre`);
      return;
    }
    row.genre = genre;
    filled += 1;
    console.log(`${row.slug} → ${genre}`);
  } catch (error) {
    failures.push(`${row.slug}: ${error.message}`);
  }
}, {concurrency});

if (!dryRun && filled > 0) await writeGames(rows);

console.log(`${dryRun ? '将补全' : '已补全'} ${filled} 条 genre；失败 ${failures.length} 条`);
for (const failure of failures) console.error(`  ${failure}`);
if (failures.length) process.exitCode = 1;
