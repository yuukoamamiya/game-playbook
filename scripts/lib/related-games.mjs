// 「相关游戏」的排序规则。
//
// 依次按 同系列 → 共同的批评语境 → 同类型 选人。同一年份或评分接近本身
// 并不构成联系：侧边栏已经按年份导航，再列一批"同年份作品"没有信息量，
// 所以没有可解释的关系时宁可不显示。
//
// 批评语境只认专题 / 研究文章（普通评测每家都写），并按媒体稀有度加权：
// 出现在不到约 8% 页面上的媒体才算数，这样 Game Studies、4Gamer 长文、
// Aftermath 会被选中，IGN / GameSpot / Eurogamer 不会。

import {compareText} from './csv.mjs';

const RELATED_LIMIT = 4;
const MIN_CRITIC_WEIGHT = 2.5;
const MIN_GENRE_WEIGHT = 2.5;

function genreTokens(genre) {
  return new Set(String(genre ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2));
}

/** 媒体稀有度权重：出现在越多页面上的媒体，越说明不了两作有什么共同点。 */
function buildSiteWeights(pages) {
  const frequency = new Map();
  for (const page of pages) {
    for (const site of new Set(page.sources.map((source) => source.site))) {
      frequency.set(site, (frequency.get(site) ?? 0) + 1);
    }
  }
  return new Map([...frequency].map(([site, count]) => [site, Math.log(pages.length / count)]));
}

function buildGenreWeights(pages, genreBySlug) {
  const frequency = new Map();
  const total = pages.filter((page) => genreBySlug.get(page.slug)).length;
  for (const page of pages) {
    for (const token of genreTokens(genreBySlug.get(page.slug))) {
      frequency.set(token, (frequency.get(token) ?? 0) + 1);
    }
  }
  return new Map([...frequency].map(([token, count]) => [token, Math.log(Math.max(1, total) / count)]));
}

function isCriticalSource(source) {
  return source.kind !== 'review' || source.filter_group === 'scholar';
}

function criticalSites(game) {
  return new Set(game.sources.filter(isCriticalSource).map((source) => source.site));
}

function sharedCriticWeight(left, right, siteWeight) {
  const rightSites = criticalSites(right);
  let strongest = 0;
  for (const site of criticalSites(left)) {
    if (!rightSites.has(site)) continue;
    // 取最稀有的那家，而不是把几家普通媒体累加成一个"共同语境"。
    strongest = Math.max(strongest, siteWeight.get(site) ?? 0);
  }
  return strongest;
}

function sharedGenreWeight(left, right, genreBySlug, genreWeight) {
  const rightTokens = genreTokens(genreBySlug.get(right.slug));
  let total = 0;
  for (const token of genreTokens(genreBySlug.get(left.slug))) {
    if (!rightTokens.has(token)) continue;
    total += genreWeight.get(token) ?? 0;
  }
  return total;
}

/**
 * 预先算好系列分组和两份 IDF 权重，供每一页复用。
 *
 * @param {Array<object>} pages 合并后的页面列表（需带 slug/sources）。
 * @param {Map<string, string>} series assignSeries() 的结果。
 * @param {Map<string, string>} genreBySlug slug → Metacritic 类型。
 */
export function buildRelatedContext(pages, series, genreBySlug) {
  return {
    series,
    genreBySlug,
    siteWeight: buildSiteWeights(pages),
    genreWeight: buildGenreWeights(pages, genreBySlug),
  };
}

/**
 * 为某一页挑选最多 4 个相关游戏。
 *
 * @returns {Array<{slug: string, title: string, year: number|null, score: number|null}>}
 */
export function relatedGames(game, pages, context) {
  const {series, genreBySlug, siteWeight, genreWeight} = context;
  const scoreDelta = (candidate) => Math.abs((candidate.score ?? 0) - (game.score ?? 0));
  const yearDelta = (candidate) => Math.abs(
    (candidate.releaseYear ?? 9999) - (game.releaseYear ?? 9999),
  );

  const candidates = pages
    .filter((candidate) => candidate.slug !== game.slug)
    .map((candidate) => {
      const critics = sharedCriticWeight(game, candidate, siteWeight);
      const genre = sharedGenreWeight(game, candidate, genreBySlug, genreWeight);
      // -1 表示没有可解释的联系，不进列表。0 同系列，1 共同批评语境，2 同类型。
      const tier = series.get(candidate.slug) === series.get(game.slug) ? 0
        : critics >= MIN_CRITIC_WEIGHT ? 1
          : genre >= MIN_GENRE_WEIGHT ? 2
            : -1;
      return {candidate, critics, genre, tier};
    })
    .filter((entry) => entry.tier >= 0);

  candidates.sort((left, right) => {
    if (left.tier !== right.tier) return left.tier - right.tier;
    if (left.tier === 0) {
      return yearDelta(left.candidate) - yearDelta(right.candidate)
        || scoreDelta(left.candidate) - scoreDelta(right.candidate)
        || compareText(left.candidate.slug, right.candidate.slug);
    }
    if (left.tier === 1) {
      return right.critics - left.critics
        || scoreDelta(left.candidate) - scoreDelta(right.candidate)
        || compareText(left.candidate.slug, right.candidate.slug);
    }
    return right.genre - left.genre
      || scoreDelta(left.candidate) - scoreDelta(right.candidate)
      || compareText(left.candidate.slug, right.candidate.slug);
  });

  return candidates.slice(0, RELATED_LIMIT).map(({candidate}) => ({
    slug: candidate.slug,
    title: candidate.title,
    year: candidate.releaseYear,
    score: candidate.score,
  }));
}
