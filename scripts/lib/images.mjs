// Shared image download/convert/document-update helpers for the cover scripts.

import {execFile} from 'node:child_process';
import {access, open, readFile, unlink, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {promisify} from 'node:util';

import {fetchWithTimeout} from './fetch.mjs';

const execFileAsync = promisify(execFile);

/** True when the path exists (file or directory). */
export async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Parse pixel dimensions from a WebP container header (VP8X, VP8, VP8L).
 * Returns `{width, height}` or `null` when the file is missing or not WebP.
 */
export function parseWebpDimensions(buffer) {
  if (!buffer || buffer.length < 30) return null;
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
    return null;
  }
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
    const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
    return width > 0 && height > 0 ? {width, height} : null;
  }
  if (chunk === 'VP8 ') {
    const width = buffer.readUInt16LE(26) & 0x3fff;
    const height = buffer.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? {width, height} : null;
  }
  if (chunk === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return width > 0 && height > 0 ? {width, height} : null;
  }
  return null;
}

/** Read pixel dimensions from the first 64 bytes of a WebP file. */
export async function readWebpDimensions(filePath) {
  let handle;
  try {
    handle = await open(filePath, 'r');
    const buffer = Buffer.alloc(64);
    const {bytesRead} = await handle.read(buffer, 0, buffer.length, 0);
    return parseWebpDimensions(buffer.subarray(0, bytesRead));
  } catch {
    return null;
  } finally {
    await handle?.close().catch(() => {});
  }
}

/** Download an image and reject empty/placeholder responses. */
export async function fetchImageSource(url, {minBytes = 1000, timeoutMs = 45000, proxy = false} = {}) {
  const response = await fetchWithTimeout(url, {}, {timeoutMs, proxy});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < minBytes) throw new Error(`image too small (${buffer.length} bytes)`);
  return buffer;
}

/** Convert an image file to WebP with ffmpeg. */
export async function convertToWebp(inputPath, outputPath, {quality = 82} = {}) {
  await execFileAsync('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', inputPath,
    '-c:v', 'libwebp', '-q:v', String(quality), outputPath,
  ]);
}

/** Write a downloaded image buffer through a temp file and convert it to WebP. */
export async function saveWebp(buffer, outputPath, {quality = 82, tmpDir} = {}) {
  const tempPath = resolve(tmpDir ?? dirname(outputPath), `.tmp-${process.pid}-${Math.random().toString(36).slice(2)}.img`);
  try {
    await writeFile(tempPath, buffer);
    await convertToWebp(tempPath, outputPath, {quality});
  } finally {
    await unlink(tempPath).catch(() => {});
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Insert the cover image under the game page's H1 unless it is already there.
 *
 * `marker` overrides the "already has an image" detection (the IGN collector
 * also accepts the older `/img/reviews/<slug>.jpg` form). `missingDoc: 'skip'`
 * makes a missing page a no-op instead of an error.
 */
export async function updateDocument(slug, {
  docsDir,
  imagePath = `/img/reviews-webp/${slug}.webp`,
  marker,
  missingDoc = 'throw',
  alt,
} = {}) {
  const docPath = resolve(docsDir, `${slug}.mdx`);
  let doc;
  try {
    doc = await readFile(docPath, 'utf8');
  } catch (error) {
    if (missingDoc === 'skip' && error.code === 'ENOENT') return false;
    throw error;
  }
  if ((marker ?? new RegExp(escapeRegExp(imagePath))).test(doc)) return false;

  const heading = doc.match(/^#\s+.*$/m);
  if (!heading) throw new Error(`${slug}.mdx has no H1 heading`);
  const title = heading[0].replace(/^#\s+/, '').trim() || slug;
  const imageLine = `![${alt ?? `${title} 游戏头图`}](${imagePath})`;
  await writeFile(docPath, doc.replace(heading[0], `${heading[0]}\n\n${imageLine}`), 'utf8');
  return true;
}
