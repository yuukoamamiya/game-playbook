import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

import {root} from './data-store.mjs';
import {siteDescription, siteTitle, siteUrl} from './lib/site.mjs';

const catalogPath = resolve(root, 'src/generated/catalog.json');
const outputPath = resolve(root, 'build/llms.txt');

const entries = JSON.parse(await readFile(catalogPath, 'utf8'));
if (!Array.isArray(entries)) throw new Error(`${catalogPath} must contain a JSON array`);

const lines = [
  `# ${siteTitle}`,
  '',
  `> ${siteDescription}`,
  '',
  '每个游戏页面包含：平台、发售年份、Metacritic 评分、档案速览、按媒体分标签的中文译文、'
    + '原文链接、版本信息和相关游戏。评分与平台数据来自 Metacritic，译文来自 IGN、GameSpot、'
    + 'Eurogamer、Unwinnable、Game Studies 等媒体。',
  '',
  `- 关于与收录标准：${siteUrl}/docs/about/`,
  `- 游戏文档库：${siteUrl}/docs/games/`,
  '',
  '## 游戏',
  '',
];

for (const entry of entries) {
  lines.push(`- [${entry.title}](${siteUrl}/docs/games/${entry.slug}/): ${entry.description}`);
}

lines.push('');
await writeFile(outputPath, lines.join('\n'), 'utf8');
console.log(`Wrote ${entries.length} entries to build/llms.txt`);
