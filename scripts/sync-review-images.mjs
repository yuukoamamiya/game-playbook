import {copyFile, mkdir, readdir, rm, stat} from 'node:fs/promises';
import {dirname, extname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const defaultSourceRoot = resolve(root, 'content/reviews/en');
const defaultTargetRoot = resolve(root, 'static/img/reviews-gs');
const imageExtensions = new Set(['.webp', '.jpg', '.png']);

// Review illustrations live next to the private English sources so that the
// Markdown is self-contained. Docusaurus can only serve files under static/,
// so copy them there before start/build. The copies are generated, not tracked.
//
// The copy is incremental (mtime/size check) and cleans up orphaned targets
// whose source images were removed or renamed.

async function syncDirectory(source, target, stats) {
  const keepNames = new Set();

  for (const entry of await readdir(source, {withFileTypes: true})) {
    const from = resolve(source, entry.name);
    const to = resolve(target, entry.name);
    if (entry.isDirectory()) {
      keepNames.add(entry.name);
      await mkdir(to, {recursive: true});
      await syncDirectory(from, to, stats);
      continue;
    }
    if (!entry.isFile() || !imageExtensions.has(extname(entry.name).toLowerCase())) continue;

    keepNames.add(entry.name);
    const [sourceInfo, targetInfo] = await Promise.all([
      stat(from),
      stat(to).catch(() => null),
    ]);
    if (targetInfo && targetInfo.size === sourceInfo.size && targetInfo.mtimeMs >= sourceInfo.mtimeMs) {
      stats.skipped += 1;
      continue;
    }
    await copyFile(from, to);
    stats.copied += 1;
  }

  for (const entry of await readdir(target, {withFileTypes: true})) {
    if (keepNames.has(entry.name)) continue;
    await rm(resolve(target, entry.name), {recursive: true, force: true});
    stats.removed += 1;
  }
}

export async function syncReviewImages({
  sourceRoot = defaultSourceRoot,
  targetRoot = defaultTargetRoot,
} = {}) {
  const stats = {copied: 0, skipped: 0, removed: 0};

  let sourceExists = true;
  try {
    sourceExists = (await stat(sourceRoot)).isDirectory();
  } catch {
    sourceExists = false;
  }

  if (!sourceExists) {
    return {...stats, sourceMissing: true};
  }

  await mkdir(targetRoot, {recursive: true});
  const activeSlugs = new Set();

  for (const slug of await readdir(sourceRoot)) {
    const source = resolve(sourceRoot, slug, 'images');
    let info;
    try {
      info = await stat(source);
    } catch {
      continue;
    }
    if (!info.isDirectory()) continue;
    activeSlugs.add(slug);
    const target = resolve(targetRoot, slug);
    await mkdir(target, {recursive: true});
    await syncDirectory(source, target, stats);
  }

  for (const entry of await readdir(targetRoot, {withFileTypes: true})) {
    if (activeSlugs.has(entry.name)) continue;
    await rm(resolve(targetRoot, entry.name), {recursive: true, force: true});
    stats.removed += 1;
  }

  return {...stats, sourceMissing: false};
}

async function main() {
  const result = await syncReviewImages();
  if (result.sourceMissing) {
    console.log(`No review image sources at ${defaultSourceRoot}; nothing to sync.`);
    return;
  }
  console.log(
    `synced ${result.copied} review images (${result.skipped} unchanged, ${result.removed} removed) to static/img/reviews-gs`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
