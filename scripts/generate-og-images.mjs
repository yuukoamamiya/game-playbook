import {execFile} from 'node:child_process';
import {access, mkdir, readFile, stat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

import {compareText} from './lib/csv.mjs';

const execFileAsync = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = resolve(root, 'src/generated/catalog.json');
const heroDir = resolve(root, 'static/img/reviews-webp');
const outputDir = resolve(root, 'static/img/og');
const force = process.argv.includes('--force');
const all = process.argv.includes('--all');
const limit = all ? Infinity : 50;

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function isFresh(input, output) {
  try {
    const [inputStat, outputStat] = await Promise.all([stat(input), stat(output)]);
    return outputStat.mtimeMs >= inputStat.mtimeMs;
  } catch {
    return false;
  }
}

async function render(input, output) {
  await execFileAsync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    input,
    '-vf',
    'scale=1200:630:force_original_aspect_ratio=increase,crop=1200:630',
    '-c:v',
    'libwebp',
    '-quality',
    '65',
    '-compression_level',
    '6',
    output,
  ]);
}

const entries = JSON.parse(await readFile(catalogPath, 'utf8'));
if (!Array.isArray(entries)) throw new Error(`${catalogPath} must contain a JSON array`);

const selected = [...entries]
  .filter((entry) => entry.year != null || entry.score != null)
  .sort((left, right) => (
    (right.score ?? -1) - (left.score ?? -1)
    || (left.year ?? 0) - (right.year ?? 0)
    || compareText(left.slug, right.slug)
  ))
  .slice(0, limit);

await mkdir(outputDir, {recursive: true});

let made = 0;
let skipped = 0;
const missing = [];

for (const entry of selected) {
  const input = resolve(heroDir, `${entry.slug}.webp`);
  const output = resolve(outputDir, `${entry.slug}.webp`);
  if (!(await exists(input))) {
    missing.push(entry.slug);
    continue;
  }
  if (!force && await isFresh(input, output)) {
    skipped += 1;
    continue;
  }
  await render(input, output);
  made += 1;
}

console.log(`OG images: ${made} generated, ${skipped} up to date, ${missing.length} missing hero`);
if (missing.length) console.log(`Missing heroes: ${missing.join(', ')}`);
