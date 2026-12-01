// Shared site identity for the Node-side build tools (remark plugin, llms.txt,
// post-build checks). `docusaurus.config.ts` keeps the same default URL; it is
// duplicated there because the config is compiled by Docusaurus, not plain Node.
export const siteUrl = (process.env.SITE_URL ?? 'https://game-playbook.amamiyayuuko.com')
  .replace(/\/+$/, '');
export const siteTitle = 'Playbook 游戏档案';
export const siteDescription = 'Metacritic 高分游戏的中文评测档案，收录平台、评分与多家媒体的评测译文。';
export const siteLanguage = 'zh-Hans';
