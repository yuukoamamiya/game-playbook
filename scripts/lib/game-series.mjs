// 同系列判定。
//
// 主数据里没有 franchise / series 字段，这里只根据英文标题做启发式判断：
// 系族作品通常共享标题前缀（"Half-Life" / "Half-Life 2" / "Half-Life: Alyx"），
// 所以先把标题归一到「系列核心词」，再看两个标题的核心词是否互为前缀。
//
// 归一化步骤：
// 1. 去掉尾部括号标注（"(2005)"、"(Remake)"）；
// 2. 去掉 " - Definitive Edition" 这类版本后缀；
// 3. 去掉 "Bayonetta + Bayonetta 2" 这类合集里的第二个作品；
// 4. 截断到第一个冒号之前（"Final Fantasy XIV: Endwalker" → "Final Fantasy XIV"）；
// 5. 小写后按非字母数字切词，丢掉冠词、介词等虚词。
//
// 前缀判定还有两条限制：
// - 只有单个词的前缀必须是「有辨识度」的词，`SINGLE_TOKEN_DENY` 里的通用词
//   不能单独成组（否则 Dragon Age 会和 Dragon Quest 同组）；
// - 人名冠名（Sid Meier's、Tom Clancy's）本身不构成系列，只有前缀超出人名
//   范围才算（"Tony Hawk's Pro Skater 2/3/4" 属于同一系列，
//   "Sid Meier's Alpha Centauri" 和 "Sid Meier's Civilization" 不属于）。

const STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'and', 'or', 'for', 'to', 'in', 'on', 'at', 'with',
  'from', 'by', 'part',
]);

// 通用词不能靠单个词就认定同系列。新增误判时把词加到这里。
const SINGLE_TOKEN_DENY = new Set([
  'super', 'mega', 'ultra', 'dragon', 'world', 'star', 'grand', 'final',
  'black', 'white', 'new', 'great', 'dark', 'last', 'lost', 'little', 'big',
  'real', 'game', 'project', 'war', 'age', 'king', 'queen', 'animal', 'mario',
]);

// 人名冠名：后面必须还有别的词才算同系列。
const PERSON_BRANDS = [
  ['sid', "meier's"],
  ['tom', "clancy's"],
  ['tony', "hawk's"],
];

// 系列名不在标题开头的作品。模式按原始标题匹配，命中后直接归到同一组，
// 不再看前缀（"Empire: Total War" / "Rome: Total War" / "Total War: Shogun 2"）。
const PHRASE_SERIES = [
  {key: 'total war', pattern: /\btotal war\b/i},
  {key: 'no one lives forever', pattern: /no one lives forever/i},
  {key: 'vampire survivors', pattern: /vampire survivors/i},
];

function stripEditionSuffix(title) {
  return title
    .replace(/\s*\([^()]*\)\s*$/g, '')
    .replace(/\s+[-–—]\s+.*$/, '')
    .trim();
}

function stripBundleSuffix(title) {
  const index = title.search(/\s\+\s/);
  if (index === -1) return title;
  const head = title.slice(0, index);
  const tail = title.slice(index + 3).trim();
  // "Bayonetta + Bayonetta 2" 是合集；"Mario + Rabbids" 是作品名的一部分。
  const headToken = head.toLowerCase().split(/\s+/)[0];
  const tailToken = tail.toLowerCase().split(/\s+/)[0];
  return headToken && headToken === tailToken ? head : title;
}

/** 标题归一化后剩下的系列核心词，例如 "the sims 2" → ['sims', '2']。 */
export function seriesTokens(title) {
  const normalized = stripBundleSuffix(stripEditionSuffix(String(title)))
    .replace(/[’‘]/g, "'")
    .split(':')[0]
    .toLowerCase();
  return normalized
    .split(/[^a-z0-9']+/)
    .map((token) => token.replace(/^'+|'+$/g, ''))
    .filter((token) => token && !STOPWORDS.has(token));
}

function phraseKey(title) {
  return PHRASE_SERIES.find((series) => series.pattern.test(String(title)))?.key ?? null;
}

function sharedPrefixLength(left, right) {
  const length = Math.min(left.length, right.length);
  let index = 0;
  while (index < length && left[index] === right[index]) index += 1;
  return index;
}

function isPersonBrand(prefix) {
  return PERSON_BRANDS.some((brand) => (
    brand.length === prefix.length && brand.every((token, index) => prefix[index] === token)
  ));
}

/** 两个归一化后的标题核心词是否指向同一系列。 */
export function sharesSeries(leftTokens, rightTokens) {
  const shared = sharedPrefixLength(leftTokens, rightTokens);
  if (shared === 0) return false;
  // 同一个标题的不同版本（"Resident Evil 4" / "Resident Evil 4 (2005)"）。
  if (shared === leftTokens.length && shared === rightTokens.length) return true;
  const prefix = leftTokens.slice(0, shared);
  if (isPersonBrand(prefix)) return false;
  if (shared === 1) return prefix[0].length >= 4 && !SINGLE_TOKEN_DENY.has(prefix[0]);
  return true;
}

/**
 * 把页面按系列分组。
 *
 * @param {Array<{slug: string, title: string}>} games 使用英文原名。
 * @returns {Map<string, string>} slug → 系列组标识（该组里码位最小的 slug）。
 */
export function assignSeries(games) {
  const entries = games.map((game) => ({
    slug: game.slug,
    tokens: seriesTokens(game.title),
    phrase: phraseKey(game.title),
  }));
  const parent = entries.map((_, index) => index);

  const find = (index) => {
    let current = index;
    while (parent[current] !== current) {
      parent[current] = parent[parent[current]];
      current = parent[current];
    }
    return current;
  };
  const union = (left, right) => {
    const leftRoot = find(left);
    const rightRoot = find(right);
    if (leftRoot !== rightRoot) parent[Math.max(leftRoot, rightRoot)] = Math.min(leftRoot, rightRoot);
  };

  const byPhrase = new Map();
  for (const [index, entry] of entries.entries()) {
    if (!entry.phrase) continue;
    if (byPhrase.has(entry.phrase)) union(byPhrase.get(entry.phrase), index);
    else byPhrase.set(entry.phrase, index);
  }

  for (let left = 0; left < entries.length; left += 1) {
    for (let right = left + 1; right < entries.length; right += 1) {
      if (sharesSeries(entries[left].tokens, entries[right].tokens)) union(left, right);
    }
  }

  // 没有同系列对象的页面单独成组，但仍给一个稳定标识。
  const groups = new Map();
  const members = new Map();
  for (const [index, entry] of entries.entries()) {
    const root = find(index);
    const list = members.get(root) ?? [];
    list.push(entry.slug);
    members.set(root, list);
  }
  for (const list of members.values()) {
    const key = [...list].sort()[0];
    for (const slug of list) groups.set(slug, key);
  }
  return groups;
}
