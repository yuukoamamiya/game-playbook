import assert from 'node:assert/strict';
import test from 'node:test';

import {assignSeries, seriesTokens, sharesSeries} from '../scripts/lib/game-series.mjs';
import {buildRelatedContext, relatedGames} from '../scripts/lib/related-games.mjs';

function page(slug, overrides = {}) {
  return {
    slug,
    title: slug,
    score: 90,
    releaseYear: 2000,
    sources: [],
    ...overrides,
  };
}

function contextFor(pages, genreBySlug = new Map()) {
  return buildRelatedContext(
    pages,
    assignSeries(pages.map(({slug, title}) => ({slug, title}))),
    genreBySlug,
  );
}

// 每个 filler 都有独一无二的类型，只用来稀释 IDF，不会和被测页面产生关系。
function fillers(count) {
  return Array.from({length: count}, (_, index) => page(`filler-${index}`, {
    title: `Filler ${index}`,
    sources: [{site: `filler-site-${index}`, kind: 'review', language: 'en', score: null, url: `/f${index}`}],
  }));
}

function fillerGenres(pages) {
  return new Map(pages
    .filter(({slug}) => slug.startsWith('filler-'))
    .map(({slug}) => [slug, `FillerGenre${slug.slice('filler-'.length)}`]));
}

test('seriesTokens drops editions, bundles and subtitle tails', () => {
  assert.deepEqual(
    seriesTokens('The Legend of Zelda: Breath of the Wild - Nintendo Switch 2 Edition'),
    ['legend', 'zelda'],
  );
  assert.deepEqual(seriesTokens('Resident Evil 4 (2005)'), ['resident', 'evil', '4']);
  assert.deepEqual(seriesTokens('Bayonetta + Bayonetta 2'), ['bayonetta']);
  assert.deepEqual(seriesTokens('Mario + Rabbids Sparks of Hope'), ['mario', 'rabbids', 'sparks', 'hope']);
  assert.deepEqual(seriesTokens('The Sims 2'), ['sims', '2']);
});

test('sharesSeries keeps franchises together without generic-word noise', () => {
  const halfLife = seriesTokens('Half-Life');
  assert.ok(sharesSeries(halfLife, seriesTokens('Half-Life 2')));
  assert.ok(sharesSeries(halfLife, seriesTokens('Half-Life: Alyx')));
  assert.ok(sharesSeries(seriesTokens('Portal'), seriesTokens('Portal 2')));
  assert.ok(sharesSeries(seriesTokens('Total War: Shogun 2'), seriesTokens('Total War: Shogun 2')));
  assert.ok(!sharesSeries(seriesTokens('Dragon Age: Origins'), seriesTokens('Dragon Quest V: Hand of the Heavenly Bride')));
  assert.ok(!sharesSeries(seriesTokens('World of Warcraft'), seriesTokens('World of Goo')));
  assert.ok(!sharesSeries(seriesTokens('Super Mario Odyssey'), seriesTokens('Super Smash Bros. Ultimate')));
  assert.ok(!sharesSeries(seriesTokens('Animal Crossing: New Horizons'), seriesTokens('Animal Well')));
  assert.ok(
    !sharesSeries(
      seriesTokens("Sid Meier's Alpha Centauri"),
      seriesTokens("Sid Meier's Civilization V"),
    ),
  );
  assert.ok(
    sharesSeries(
      seriesTokens("Sid Meier's Civilization III"),
      seriesTokens("Sid Meier's Civilization V"),
    ),
  );
});

test('assignSeries groups phrase series and keeps spin-offs separate', () => {
  const groups = assignSeries([
    {slug: 'empire-total-war', title: 'Empire: Total War'},
    {slug: 'rome-total-war', title: 'Rome: Total War'},
    {slug: 'shogun-2', title: 'Total War: Shogun 2'},
    {slug: 'mario-kart-8', title: 'Mario Kart 8 Deluxe'},
    {slug: 'mario-luigi', title: 'Mario & Luigi: Superstar Saga'},
    {slug: 'mario-odyssey', title: 'Super Mario Odyssey'},
  ]);
  assert.equal(groups.get('empire-total-war'), groups.get('rome-total-war'));
  assert.equal(groups.get('rome-total-war'), groups.get('shogun-2'));
  assert.notEqual(groups.get('mario-kart-8'), groups.get('mario-luigi'));
  assert.notEqual(groups.get('mario-luigi'), groups.get('mario-odyssey'));
  assert.notEqual(groups.get('mario-odyssey'), groups.get('mario-kart-8'));
});

test('relatedGames no longer falls back to same-year or same-score games', () => {
  const pages = [
    page('alpha', {title: 'Alpha', releaseYear: 2010, score: 90}),
    page('beta', {title: 'Beta', releaseYear: 2010, score: 90}),
  ];
  assert.deepEqual(relatedGames(pages[0], pages, contextFor(pages)), []);
});

test('relatedGames puts the same series first', () => {
  const pages = [
    page('half-life', {title: 'Half-Life', releaseYear: 1998, score: 96}),
    page('half-life-2', {title: 'Half-Life 2', releaseYear: 2004, score: 96}),
    page('other', {title: 'Other', releaseYear: 2004, score: 96}),
  ];
  const genres = new Map([['half-life-2', 'FPS'], ['other', 'FPS'], ['half-life', 'FPS']]);
  const related = relatedGames(pages[1], pages, contextFor(pages, genres));
  assert.equal(related[0].slug, 'half-life');
});

test('relatedGames falls back to shared genre tokens', () => {
  const pages = [
    page('celeste', {title: 'Celeste'}),
    page('hollow-knight', {title: 'Hollow Knight'}),
    page('super-mario-world', {title: 'Super Mario World'}),
    ...fillers(25),
  ];
  const genres = new Map([
    ...fillerGenres(pages),
    ['celeste', '2D Platformer'],
    ['hollow-knight', '2D Platformer'],
    ['super-mario-world', '2D Platformer'],
  ]);
  const related = relatedGames(pages[1], pages, contextFor(pages, genres));
  assert.deepEqual(related.map(({slug}) => slug), ['celeste', 'super-mario-world']);
});

test('relatedGames only counts rare outlets with critical articles', () => {
  // 30 页里只有 2 页被同一个冷门媒体写过文章：IDF 权重 ln(15) ≈ 2.7，达标。
  const pages = [
    page('a', {title: 'Alpha', sources: [{site: 'gamestudies', kind: 'essay', language: 'en', score: null, url: '/a'}]}),
    page('b', {title: 'Beta', sources: [{site: 'gamestudies', kind: 'essay', language: 'en', score: null, url: '/b'}]}),
    ...Array.from({length: 28}, (_, index) => page(`filler-${index}`, {title: `Filler ${index}`})),
  ];
  const related = relatedGames(pages[0], pages, contextFor(pages));
  // 没有类型数据、标题也无关联，能选中 b 只可能来自共同媒体这一层。
  assert.deepEqual(related.map(({slug}) => slug), ['b']);

  // 同一批页面只写普通评测时不构成"共同的批评语境"。
  const reviewsOnly = pages.map((entry) => ({
    ...entry,
    sources: entry.sources.map((source) => ({...source, kind: 'review'})),
  }));
  assert.deepEqual(relatedGames(reviewsOnly[0], reviewsOnly, contextFor(reviewsOnly)), []);
});

test('relatedGames caps the list at four entries', () => {
  const pages = [
    ...Array.from({length: 8}, (_, index) => page(`game-${index}`, {title: `Game ${index}`})),
    ...fillers(40),
  ];
  const genres = new Map([
    ...fillerGenres(pages),
    ...Array.from({length: 8}, (_, index) => [`game-${index}`, '2D Platformer']),
  ]);
  const related = relatedGames(pages[0], pages, contextFor(pages, genres));
  assert.equal(related.length, 4);
  assert.ok(related.every(({slug}) => slug.startsWith('game-')));
});

test('relatedGames output is stable regardless of page order', () => {
  const pages = [
    page('a', {title: 'Alpha', score: 90}),
    page('b', {title: 'Beta', score: 91}),
    page('c', {title: 'Gamma', score: 90}),
    page('d', {title: 'Delta', score: 89}),
    ...fillers(36),
  ];
  const genres = new Map([
    ...fillerGenres(pages),
    ...['a', 'b', 'c', 'd'].map((slug) => [slug, '4X Strategy']),
  ]);
  const forward = relatedGames(pages[0], pages, contextFor(pages, genres));
  const backward = relatedGames(pages[0], [...pages].reverse(), contextFor([...pages].reverse(), genres));
  assert.deepEqual(forward, backward);
  assert.equal(forward.length, 3);
});
