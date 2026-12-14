import {mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readGames} from './data-store.mjs';
import {PROXY_URL, userAgent} from './lib/fetch.mjs';
import {exists} from './lib/images.mjs';
import {getIgnTargets} from './lib/ign-review-targets.mjs';
import {fetchAndRenderIgnTarget} from './lib/ign-review-render.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'content/reviews/en');
const force = process.argv.includes('--force');
const delayMs = Number(process.env.IGN_DELAY_MS ?? 1200);

function extractNextData(html) {
  const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

function pageFromNextData(data) {
  const page = data?.props?.pageProps?.page;
  if (!page || typeof page.processedHtml !== 'string') return null;
  return page;
}

const cache = new Map();
const execFileP = promisify(execFile);
const PROXY = PROXY_URL;

// IGN returns 403 to undici's TLS fingerprint even through the proxy, while
// curl gets a normal 200. Keep the curl path so the batch stays reproducible.
async function fetchHtml(url) {
  const tmp = resolve(tmpdir(), `ign-${process.pid}-${Math.random().toString(36).slice(2)}.html`);
  try {
    const args = ['-sS', '-L', '-m', '45', '-A', userAgent, '-o', tmp, '-w', '%{http_code}'];
    if (PROXY) args.push('-x', PROXY);
    args.push('--', url);
    const {stdout} = await execFileP('curl', args, {maxBuffer: 1024 * 1024});
    const status = Number(stdout.trim());
    return {status, html: status === 200 ? await readFile(tmp, 'utf8') : ''};
  } finally {
    await rm(tmp, {force: true});
  }
}

async function fetchPage(url) {
  if (cache.has(url)) return cache.get(url);
  const {status, html} = await fetchHtml(url);
  const page = status === 200 ? pageFromNextData(extractNextData(html)) : null;
  const result = {status, page};
  cache.set(url, result);
  return result;
}

await mkdir(outDir, {recursive: true});
const rows = await readGames();

const targets = getIgnTargets(rows);

let written = 0;
let skipped = 0;
let failed = 0;

// Sequential by design: IGN rate-limits scrapers and `IGN_DELAY_MS` paces it.
for (const {row, sourceUrl} of targets) {
  const outPath = resolve(outDir, `${row.slug}.md`);
  if (!force && await exists(outPath)) {
    skipped += 1;
    console.log(`SKIP  ${row.slug}`);
    continue;
  }
  try {
    const {status, page, markdown} = await fetchAndRenderIgnTarget({row, sourceUrl}, fetchPage);
    if (!page) {
      failed += 1;
      console.log(`FAIL  ${row.slug} | HTTP ${status} | no article body | ${sourceUrl}`);
      continue;
    }
    await writeFile(outPath, markdown, 'utf8');
    written += 1;
    console.log(`OK    ${row.slug} | ${page.review?.score ?? '-'}/10 | ${sourceUrl}`);
  } catch (error) {
    failed += 1;
    console.log(`ERROR ${row.slug} | ${error.message} | ${sourceUrl}`);
  }
  await new Promise((resolveDelay) => setTimeout(resolveDelay, delayMs));
}

console.log(`\nwritten ${written} | skipped ${skipped} | failed ${failed} | targets ${targets.length}`);
if (failed) process.exitCode = 1;
