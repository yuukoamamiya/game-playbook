import {readFile, writeFile, mkdir, rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {readGames, root} from './data-store.mjs';
import {flagList, positionalArgs} from './lib/args.mjs';
import {PROXY_URL, sleep, userAgent} from './lib/fetch.mjs';
import {decodeHtml} from './lib/csv.mjs';
import {createSerializer, parseConcurrency, pool} from './lib/concurrency.mjs';
import {chooseReviewOutputPath} from './lib/review-output.mjs';

const execFileP = promisify(execFile);

const enDir = resolve(root, 'content/reviews/en');
const PROXY = PROXY_URL;

// Some sites return 403/timeout to a direct connection and only respond through
// the local proxy (v2rayN); mark those with `proxy: true`. Avoid curl's
// `--ssl-no-revoke` here: Cloudflare (e.g. Unwinnable) rejects that handshake.
//
// TODO(data): move this site table to data/review-sites.json once the data
// files are consolidated; keep it here for now to avoid a big diff.
const SITES = {
  // GameSpot serves a full page to `facebookexternalhit` but 403s browser-like
  // agents; keep its body boundary on the WordPress `entry-content` block.
  gamespot: { start: /<div class="entry-content[^"]*">/, end: /<h2[^>]*>\s*Review Verdict\s*<\/h2>|<div[^>]*class="[^"]*review-verdict/, userAgent: 'facebookexternalhit/1.1', strip: [/Advertisement\s*/g] },
  gamedeveloper: { start: /<div class="ArticleBase-BodyContent[^"]*"[^>]*>/, end: /<div[^>]*class="[^"]*ArticleBase-ContributorsWrapper/, proxy: true, strip: [/Read more about:[\s\S]*$/] },
  hardcoregaming101: { start: /<div class="entry-content"[^>]*>/, end: /<div[^>]*class=['"]yarpp/ },
  playlab: { start: /<div class="article__content wysiwyg"[^>]*>/, end: /<p[^>]*><strong>Publisher:/ },
  strategyandwargaming: { start: /<div class="entry-content[^"]*"[^>]*>/, end: /<div[^>]*class="[^"]*sharedaddy/, proxy: true, strip: [/### If you enjoyed the article[\s\S]*$/, /### Follow Strategy and Wargaming Socials[\s\S]*$/, /If you enjoy Strategy and Wargaming[\s\S]*$/] },
  eurogamer: { start: /<div class="article_body_content[^>]*>/, end: /<h2>\s*Read this next\s*<\/h2>|<div[^>]*class="[^"]*read-next|<footer/, proxy: true, paginate: { param: 'page', pattern: /of <span class="max">(\d+)<\/span>/ } },
  rockpapershotgun: { start: /<div class="article_body_content[^>]*>/, end: /<div[^>]*class="[^"]*read-next/, proxy: true },
  adventuregamers: { start: /<div class="[^"]*ag-content-area"/, end: /<footer/ },
  rpgsite: { start: /<div id="article-story"[^>]*>/, end: /<\/article>|<div[^>]*class="[^"]*(?:comments|related)/ },
  theatlantic: { start: /<section class="ArticleBody_root[^"]*"[^>]*>/, end: /<footer|class="ArticleBelow|class="ArticleFooter/, proxy: true },
  jesperjuul: { start: /<article id="post-[^"]*"[^>]*>/, end: /<\/article>/, minLength: 300 },
  gamestudies: { start: /<BODY[^>]*>/i, end: /<\/BODY>/i, proxy: true },
  '4gamer': { start: /<div\s+class="maintxt">/, end: /↑本文↑|↑記事内部↑|関連情報エリア|↓ソーシャルブックマーク/ },
  unwinnable: { start: /<article[^>]*>[\s\S]*?<\/header>/, end: /<\w+[^>]*class="tnp-subscription-posts"|<\w+[^>]*class="entry-bottom"|<\w+[^>]*class="related-post/, proxy: true, delay: 1500, authorPattern: /rel="author"[^>]*>([^<]+)<\/a>/, strip: [/You feel compelled to support great writing…\s*/] },
  aftermath: { start: /<article[^>]*>/, end: /<\/article>/, proxy: true },
  rpgfan: { start: /<div class="post-body post-text">/, end: /<hr\s*\/?>\s*<div class="grid-x small-12 scoreboard">/ },
  // IGN is intentionally absent: it uses the dedicated `collect-ign-reviews.mjs`
  // and its flat `content/reviews/en/<slug>.md` layout. Listing it here would
  // create a second, split copy under `en/<slug>/ign.md`.
};

// Unwinnable answers concurrent requests with a Cloudflare 403 and 4Gamer
// throttles bursts, so those sites run with concurrency=1 (serialized per site)
// even when the overall pool is wider.
const SERIAL_SITES = new Set(['unwinnable', '4gamer']);
const serialize = createSerializer();
const serializeOutput = createSerializer();

function siteConfig(site) {
  return SITES[site] ?? null;
}

function htmlToText(html) {
  return decodeHtml(
    html.replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<figure[\s\S]*?<\/figure>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<p[^>]*>/gi, '\n\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<h2[^>]*>/gi, '\n\n## ').replace(/<h3[^>]*>/gi, '\n\n### ')
      .replace(/<\/h[23]>/gi, '\n\n')
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function jsonLdMeta(html) {
  const meta = {};
  for (const block of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    let data;
    try { data = JSON.parse(block[1]); } catch { continue; }
    const nodes = [];
    const walk = (o) => {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (o['@graph']) walk(o['@graph']);
      nodes.push(o);
    };
    walk(data);
    for (const node of nodes) {
      const type = node['@type'];
      if (type !== 'Review' && type !== 'Article' && type !== 'NewsArticle' && type !== 'WebPage') continue;
      if (!meta.headline && (node.headline || node.name)) meta.headline = node.headline || node.name;
      if (!meta.author && node.author) {
        const a = Array.isArray(node.author) ? node.author[0] : node.author;
        meta.author = typeof a === 'string' ? a : (a?.name ?? '');
      }
      if (!meta.date && node.datePublished) meta.date = String(node.datePublished).slice(0, 10);
      if (!meta.score && node.reviewRating?.ratingValue) meta.score = node.reviewRating.ratingValue;
    }
  }
  return meta;
}

function extractBody(html, config) {
  const startMatch = html.match(config.start);
  if (!startMatch) return '';
  const from = startMatch.index + startMatch[0].length;
  const rest = html.slice(from);
  const endMatch = rest.match(config.end);
  const chunk = endMatch ? rest.slice(0, endMatch.index) : rest.slice(0, 60000);
  let text = htmlToText(chunk);
  for (const pattern of config.strip ?? []) text = text.replace(pattern, '');
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

// curl instead of lib/fetch.mjs on purpose: several of these sites reject
// undici's TLS fingerprint. The timeout/retry shape mirrors the shared helper.
async function fetchHtml(url, config = {}) {
  const useProxy = Boolean(config.proxy);
  const agent = config.userAgent ?? userAgent;
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await sleep(1500 * attempt);
    const tmp = resolve(tmpdir(), `mfetch-${process.pid}-${Math.random().toString(36).slice(2)}.html`);
    try {
      const args = ['-sS', '-L', '-m', '45', '-A', agent];
      if (useProxy) args.push('-x', PROXY);
      args.push('-o', tmp, '-w', '%{http_code}', '--', url);
      const {stdout} = await execFileP('curl', args, {maxBuffer: 1024 * 1024});
      const status = Number(stdout.trim());
      if (status === 200) return await readFile(tmp, 'utf8');
      lastError = new Error(`HTTP ${status}`);
      if (status !== 429 && status < 500) throw lastError;
    } finally {
      await rm(tmp, {force: true});
    }
  }
  throw lastError;
}

const args = process.argv.slice(2);
const onlySites = [...positionalArgs(args), ...flagList(args, 'site')];
const onlySlugs = flagList(args, 'slug');
const concurrency = parseConcurrency(args, 5);

async function appendPages(url, config, html, body) {
  const max = Number((html.match(config.paginate.pattern) ?? [])[1] ?? 1);
  const sep = url.includes('?') ? '&' : '?';
  for (let page = 2; page <= Math.min(max, 10); page += 1) {
    const pageUrl = `${url}${sep}${config.paginate.param}=${page}`;
    const pageBody = extractBody(await fetchHtml(pageUrl, config), config);
    if (pageBody.length < 400) break;
    body = `${body}\n\n${pageBody}`;
    if (config.delay) await sleep(config.delay);
  }
  return body;
}

const records = await readGames();
const targets = [];
const seen = new Set();
for (const rec of records) {
  for (const src of (rec.sources ?? [])) {
    if (!SITES[src.site]) continue;
    if (onlySites.length && !onlySites.includes(src.site)) continue;
    if (onlySlugs.length && !onlySlugs.includes(rec.slug)) continue;
    const key = `${rec.slug}|${src.site}|${src.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    targets.push({slug: rec.slug, title: rec.title, site: src.site, url: src.url, score: src.score});
  }
}
console.error(`targets: ${targets.length} | concurrency: ${concurrency}`);

let written = 0, skipped = 0, failed = 0;
const failures = [];

async function processOne(t) {
  const outDir = resolve(enDir, t.slug);
  await mkdir(outDir, {recursive: true});
  const {path: outPath, skip} = await chooseReviewOutputPath(outDir, t.site, t.url);
  if (skip) { skipped += 1; return; }
  try {
    const config = siteConfig(t.site);
    const html = await fetchHtml(t.url, config);
    if (config.delay) await sleep(config.delay);
    let body = extractBody(html, config);
    if (config.paginate) body = await appendPages(t.url, config, html, body);
    if (body.length < (config.minLength ?? 800)) throw new Error(`body too short (${body.length})`);
    const meta = jsonLdMeta(html);
    if (!meta.author && config.authorPattern) {
      const match = html.match(config.authorPattern);
      if (match) meta.author = decodeHtml(match[1]).trim();
    }
    const title = decodeHtml(meta.headline || t.title);
    const rawScore = meta.score ?? t.score ?? null;
    const reviewScoreYaml = rawScore == null
      ? 'null'
      : typeof rawScore === 'number'
        ? (Number.isFinite(rawScore) ? String(rawScore) : 'null')
        : JSON.stringify(String(rawScore));
    const fm = [
      '---',
      `slug: ${JSON.stringify(t.slug)}`,
      `source_title: ${JSON.stringify(title)}`,
      `source_url: ${JSON.stringify(t.url)}`,
      `source_site: ${JSON.stringify(t.site)}`,
      `review_score: ${reviewScoreYaml}`,
      'review_score_text: ""',
      `author: ${JSON.stringify(meta.author ?? '')}`,
      `published: ${JSON.stringify(meta.date ?? '')}`,
      '---',
      '',
      `# ${title} — ${t.site} Review`,
      '',
      `- Source: [${t.site}](${t.url})`,
      meta.author ? `- Author: ${meta.author}` : null,
      meta.date ? `- Published: ${meta.date}` : null,
      meta.score ? `- Score: ${meta.score}` : null,
      '',
      body,
      '',
    ].filter((line) => line !== null).join('\n');
    await writeFile(outPath, fm, 'utf8');
    written += 1;
    console.log(`OK    ${t.slug} | ${t.site} | ${body.length} chars`);
  } catch (e) {
    failed += 1;
    failures.push(`${t.slug} | ${t.site} | ${e.message} | ${t.url}`);
  }
}

await pool(targets, async (t) => {
  const task = () => processOne(t);
  if (SERIAL_SITES.has(t.site)) {
    await serialize(t.site, () => serializeOutput(`${t.slug}|${t.site}`, task));
  } else {
    await serializeOutput(`${t.slug}|${t.site}`, task);
  }
}, {concurrency});

console.log(`\nwritten ${written} | skipped ${skipped} | failed ${failed}`);
if (failures.length) console.log(`failures:\n${failures.join('\n')}`);
if (failed) process.exitCode = 1;
