import assert from 'node:assert/strict';
import {access, mkdir, mkdtemp, readFile, rm, utimes, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';

import {syncReviewImages} from '../scripts/sync-review-images.mjs';

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

test('syncReviewImages copies incrementally, ignores non-images, and removes orphans', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sync-review-images-'));
  const sourceRoot = join(root, 'en');
  const targetRoot = join(root, 'gs');

  try {
    await mkdir(join(sourceRoot, 'alpha/images'), {recursive: true});
    await mkdir(join(sourceRoot, 'beta/images'), {recursive: true});
    await writeFile(join(sourceRoot, 'alpha/images/shot-1.webp'), 'img-1');
    await writeFile(join(sourceRoot, 'alpha/images/notes.txt'), 'ignore-me');
    await writeFile(join(sourceRoot, 'beta/images/shot-2.png'), 'img-2');

    // Pre-populate stale files and an orphaned slug directory in targetRoot.
    await mkdir(join(targetRoot, 'alpha'), {recursive: true});
    await writeFile(join(targetRoot, 'alpha/stale.webp'), 'stale');
    await mkdir(join(targetRoot, 'removed-game'), {recursive: true});
    await writeFile(join(targetRoot, 'removed-game/old.webp'), 'old');

    const first = await syncReviewImages({sourceRoot, targetRoot});
    assert.equal(first.sourceMissing, false);
    assert.equal(first.copied, 2);
    assert.equal(first.skipped, 0);
    assert.equal(first.removed, 2);
    assert.equal(await readFile(join(targetRoot, 'alpha/shot-1.webp'), 'utf8'), 'img-1');
    assert.equal(await readFile(join(targetRoot, 'beta/shot-2.png'), 'utf8'), 'img-2');
    assert.equal(await exists(join(targetRoot, 'alpha/notes.txt')), false);
    assert.equal(await exists(join(targetRoot, 'alpha/stale.webp')), false);
    assert.equal(await exists(join(targetRoot, 'removed-game')), false);

    // Second run with unchanged mtimes/sizes should skip both files.
    const second = await syncReviewImages({sourceRoot, targetRoot});
    assert.equal(second.copied, 0);
    assert.equal(second.skipped, 2);
    assert.equal(second.removed, 0);

    // Updating a source file with a newer mtime and removing beta's images should update & clean up.
    await writeFile(join(sourceRoot, 'alpha/images/shot-1.webp'), 'img-1-updated');
    const future = new Date(Date.now() + 5000);
    await utimes(join(sourceRoot, 'alpha/images/shot-1.webp'), future, future);
    await rm(join(sourceRoot, 'beta/images'), {recursive: true, force: true});

    const third = await syncReviewImages({sourceRoot, targetRoot});
    assert.equal(third.copied, 1);
    assert.equal(third.skipped, 0);
    assert.equal(third.removed, 1);
    assert.equal(await readFile(join(targetRoot, 'alpha/shot-1.webp'), 'utf8'), 'img-1-updated');
    assert.equal(await exists(join(targetRoot, 'beta')), false);
  } finally {
    await rm(root, {recursive: true, force: true});
  }
});
