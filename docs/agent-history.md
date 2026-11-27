# AI 协作历史摘要

本文件保存已经完成的阶段性工作摘要。它不是当前操作规则；接手任务时先阅读仓库根目录的 `AGENTS.md`，只有需要追溯历史决策时再查阅本文件。

## 数据层与收录范围

- 早期曾使用 CSV 作为 AI 间交换层，后来因列错位问题迁移为 `data/metacritic-games.json`；CSV 不再是主数据，也不应恢复。
- Metacritic 收录范围从“MC ≥90 且 Must-Play”调整为“带有 Must-Play 即收录”；MC 分数只用于显示和排序。
- 已确认平台为 PC、Nintendo Switch、Nintendo Switch 2、Game Boy Advance、Nintendo DS、3DS、GameCube、Wii、Wii U；Metacritic 当前没有可用的 SFC/SNES 平台筛选页。PlayStation 5 按用户要求不纳入 Must-Play 扫描（用户不打算买索尼主机），`collect-metacritic-intersection.mjs` 重扫时保留 PS5 等未扫描平台的既有记录。
- 首页曾出现跨平台重复卡片和筛选时宽度变化，现已按 slug 合并游戏，并加入稳定滚动条槽位和固定主内容宽度。

## 内容与媒体

- 已建立一个游戏一个公开页面、页面内按媒体切换的 `ReviewTabs` 机制；不是每个媒体单独创建 Docusaurus 页面。
- 英文评测保存在 `content/reviews/en/`，中文译文保存在 `docs/games/`；英文目录不进入 Docusaurus 前台。
- 已完成 IGN、GameSpot 以及 PC Gamer、Eurogamer、RPG Site、Rock Paper Shotgun、RPGamer、4Gamer、Unwinnable、Aftermath、The CRPG Addict、Radical Philosophy、Jesper Juul 等来源的部分链接采集。
- `indienova` 曾临时加入，因用户确认存在版权风险已全部删除；不要恢复。
- Fami通 曾收录 8 个游戏的专栏（`ja`、`kind: feature`、无评分），因用户认为内容质量太差已全部移除；相关 source、英文源、页面标签和媒体映射均已删除，不要恢复。
- Early Access 评测可以保留。具体版本的评测仍需严格对应；文化评论、专题、历史回顾可以放宽版本对应。
- 已检查齐泽克、加洛维、东浩纪、杰斯伯·尤尔和伊安·博格斯特。当前只有加洛维和尤尔确认有文章可对应现有目录游戏；博格斯特的已确认文章对应目录外作品，因此没有落库。
- 学者文章用 `sources[].filter_group: "scholar"` 标记：`theatlantic`（博格斯特）、`jesperjuul`（尤尔）以及只有单篇文章的 `radicalphilosophy`（加洛维《Playing the Code》）和 `ctheory`（加洛维《Warcraft and Utopia》）都归入首页「学者」筛选项，卡片仍显示原始媒体名。`gamestudies` 是收录多篇论文的期刊，保持独立筛选项，其中加洛维的两篇不单独归入「学者」。
- 已补录加洛维《Warcraft and Utopia》（CTheory 2006，主要讨论《魔兽世界》）→ `world-of-warcraft`。该文以前只有 PDF，University of Victoria 期刊站现提供 HTML 全文。

## 正文补采（2026-09-17）

- 用 `scripts/collect-media-reviews.mjs` 补采了 Unwinnable（25 篇）、Aftermath（3 篇）、Rock Paper Shotgun（4 篇）、4Gamer（5 篇）、Jesper Juul（1 篇）的英文正文；其中 Unwinnable、Aftermath、Rock Paper Shotgun、Eurogamer、Game Studies、The Atlantic 需要本地代理，Unwinnable 还需 `--concurrency=1` 串行。
- 用浏览器 MCP 补采了 curl 取不到的 RPGamer（5 篇）和 IGN `mario-and-luigi-superstar-saga`（视频评测短文）；GameSpot `tony-hawks-pro-skater-3` 的正文和译文其实早已存在，此前清单是过期记录。
- 正文已翻译进对应 `docs/games/<slug>.mdx` 的 `ReviewTab`；同一媒体有多篇时使用唯一 `id`（如 `unwinnable-2`）并在标签名后加「· 2」。
- 新增 `mother-2`（MOTHER 2 / EarthBound，Wii U）、`mother-3`（Mother 3，GBA）两个条目，补采 IGN、RPGFan、Eurogamer 正文并翻译进对应 `ReviewTab`；Eurogamer 的 Mother 3 评测分两页，`scripts/collect-media-reviews.mjs` 为此新增了 `paginate` 支持。
- 当日主数据中带评分的 source 条目数：IGN 163、GameSpot 177、Eurogamer 92、RPGamer 18、RPG Site 34。

## 维护核对（2026-09-27）

- 统一英文源元数据：删除空目录 `content/reviews/en/bayonetta-plus-bayonetta-2`；为 `mother-2`、`mother-3` 补上 `source_file`，并把 `against-the-storm`、`chained-echoes`、`grand-theft-auto-san-andreas`、`mario-and-luigi-superstar-saga` 中指向不存在合并文件的 `source_file` 改为实际存在的按站点英文源。英文源仍按数据记录 `slug` 命名：升级/重制版记录（如 `persona-5-royal`、`the-legend-of-zelda-breath-of-the-wild-nintendo`）保留各自目录，用于版本专属文章，不与基础版 slug 合并。
- 4Gamer 正文边界收紧：`scripts/collect-media-reviews.mjs` 中 4Gamer 的 `end` 由不生效的 `関連タイトル` 改为 `↑本文↑|↑記事内部↑|関連情報エリア|↓ソーシャルブックマーク`，并清理了 8 个既有 4Gamer 英文源尾部的「関連情報」链接列表。
- `sources[].kind` 复核：把在原始作品记录下引用重制/合集评测的条目改为 `feature`（`grim-fandango` IGN/GameSpot＝2015 重制版，`rome-total-war` IGN＝2021 重制版，`the-elder-scrolls-iv-oblivion` IGN＝2025 重制版，`mass-effect-2` IGN＝2021《传奇版》），并在对应 `ReviewTab` 的说明中标明版本；`warcraft-iii-reign-of-chaos` 的 IGN 链接实为前瞻汇编，改为 `feature` 并在标签注明「前瞻」。
- 评分核对：`sid-meiers-civilization-iv` 的 IGN 原文给出 Overall 9，已补入 `score: 9`；其余原清单入口经核对没有可直接归入的数字评分，保持 `null`。
- 同一 URL 跨平台记录复用已复核：同作品多平台记录和基础版/升级版记录共用评测 URL 属预期行为，首页按 `site` + `url` 去重；`half-life-2` 上的 Eurogamer 文章实为《第二章》评测，已在标签和说明中标注。
- 用户决定不再实现 GitHub Raw 图片代理（Cloudflare Worker）方案，相关待办已移除。

## 新增条目（2026-09-27）

- 全平台 Must-Play 扫描发现 1 条新记录：`bayonetta-plus-bayonetta-2`（Switch 合集，MC 90）；因其评测与已有的《猎天使魔女》《猎天使魔女2》重复，通过 `page_slug` 并入 `bayonetta-2` 页面。
- 按用户要求手动收录（`content_status: manually-added`）非 Must-Play 的马力欧 RPG 系列：`mario-and-luigi-partners-in-time`（DS）、`mario-and-luigi-dream-team`（3DS）、`mario-and-luigi-paper-jam`（3DS）、`mario-and-luigi-brothership`（Switch）、`paper-mario-the-thousand-year-door`（Switch）、`yoshi-and-the-mysterious-book`（Switch 2）。
- 两个 3DS 重制版通过 `page_slug` 并入原作页面并补充版本化标签：`mario-and-luigi-superstar-saga-plus-bowsers` → `mario-and-luigi-superstar-saga`（GameSpot · 3DS 重制版，8/10）、`mario-and-luigi-bowsers-inside-story-plus-bowser` → `mario-and-luigi-bowsers-inside-story`（GameSpot · 3DS 重制版，8/10）。
- 每个新页面采集并翻译了 IGN 与 GameSpot 两篇评测；GameSpot 正文直接访问会被 Cloudflare 拦截，改用 Wayback Machine 快照（`web.archive.org`）取得正文与 JSON-LD 评分。IGN 正文用 `collect-media-reviews.mjs` 经本地代理采集。

## 仓库维护（2026-10-01）

- 新增 `.github/workflows/ci.yml`：push/PR 时执行数据校验、生成前台数据、生成物漂移检查、类型检查和脚本语法检查；本地新增 `npm run verify` 与 `npm run check:scripts`。
- `scripts/validate-games-data.mjs` 增强：检查中文页 `source_file` 是否存在、`sources[].site` 是否有 `mediaLabels` 映射、同一 URL 是否被多个站点复用（告警）；移除每次运行都出现的 `genre` 空值告警。
- 单一数据源：185 个中文页 frontmatter 精简为 `title`、`display_title`、`slug`、`translation_status`、`source_file`，移除与主数据重复的 `platform`、`metacritic_score`、`must_play`、`release_year`、`genre`、`metacritic_url`、`content_status`、`notes`、`source_title`；`docs/games/_template.mdx` 同步。
- 删除主数据中已无用的遗留 `page` 字段（页码只保留在 `notes`），`collect-metacritic-intersection.mjs` 不再写回；`media-sources.mjs` 移除已无数据引用的 legacy 媒体字段兼容代码。
- 删除 Docusaurus 脚手架残留：未引用的模板图片、`blog/`、`docs/tutorial-*`、空目录。
- 一次性迁移/批处理脚本移入 `scripts/archive/`，并加 `README.md` 说明不再运行。
- 首页合并记录时，评分相同的平台全部列出，而不是只显示第一个。

## 用户点名收录（2026-10-01）

- 按用户点名单批新增 14 个作品（`content_status: manually-added`）：塞尔达传说 织梦岛、智慧的再现、火焰之纹章 万缕千丝、三角战略、勇者斗恶龙V 天空的新娘、马力欧+疯狂兔子 星耀之愿、圣兽之王、十三机兵防卫圈、吸血鬼幸存者、吸血鬼爬行者、BALL x PIT、开拓者：正义之怒、战锤40K：行商浪人、神界：原罪。三角力量／三角力量2／最终幻想6／潜水员戴夫／神界原罪2 已在库中，未重复添加。
- 每条从 Metacritic 核对 slug、平台、评分、年份；多平台作品按所选平台查得对应分数（如 13 机兵 Switch 88、圣兽之王 Switch 89、吸血鬼幸存者 PC 86）。
- 评测入口共 47 条，覆盖 IGN／GameSpot／Eurogamer／RPG Site／RPGamer／Rock Paper Shotgun。IGN、RPG Site、Eurogamer、RPS 用仓库采集脚本；GameSpot／RPGamer 直连被 Cloudflare 或站点阻断，改用 Wayback Machine CDX 索引反查 URL 与正文。
- 每篇评测均采集英文正文（`content/reviews/en/<slug>/<site>.md`）并全文翻译进对应 `ReviewTab`；14 张头图用 `collect-game-images.mjs` 采集。
- 已知：`collect-game-images.mjs` 对带 `page_slug` 的合并记录会生成同名多余图片，需手动删除（本次清理了 16 张）。
- 修复：加洛韦《玩代码》一文挂在《文明3》《半人马座阿尔法星》《模拟人生》《虚幻竞技场》四条记录上，但此前只有《虚幻竞技场》页面有该译文，导致首页「学者」筛选项能筛出前三个却点进去看不到。现已把同一译文补进另外三个页面（每页备注按实际提及的作品调整）。

## 用户点名收录·NGC/Wii/Wii U（2026-10-01）

- 按用户点名新增 15 个作品（`manually-added`）：塞尔达传说 黄昏公主（GC 96）、风之杖（GC 96）、超级马力欧 阳光（GC 92）、波斯王子：时之沙（GC 92）、银河战士 Prime 2 回声（GC 92）、皮克敏2（GC 90）、超级马力欧 银河2（Wii 98）、超级马力欧 银河（Wii 97）、塞尔达传说 御天之剑（Wii 93）、异度神剑（Wii 92）、银河战士 Prime 三部曲（Wii 91）、大神（Wii 90）、银河战士 Prime 3 堕落（Wii 90）、超级马力欧 3D世界（Wii U 93）、异度神剑2（Switch 83）。平台值新增 `GameCube`、`Wii`、`Wii U`。
- 评测入口 36 条，全部取**原始平台**的评测（不是后来的 HD/Switch 版）：IGN 15 条（含用 IGN sitemap 缓存定位到 2002–2013 年的老评测）、GameSpot 原版 13 条（Wayback 索引反查 URL + 最新快照的 `articleBody`）、Eurogamer 原版 6 条（Wayback 前缀索引，剔除 HD/电影等错配）、RPGamer 1 条（异度神剑2）。
- 太子（PoP）GameSpot 快照只有 403、超级马力欧 银河2 没有可用新版快照，这两款未收录 GameSpot；页面保留 IGN（银河2 另有 Eurogamer）。
- 全部 15 篇评测采集英文正文并全文翻译；15 张头图用 `collect-game-images.mjs`；`src/generated/` 已重生成。

## HD 复刻补录 + Metroid Dread（2026-10-01）

- 用户确认 HD/复刻版评测也应收录：作为**补充来源加到同一页面**，用「媒体名 · HD 复刻 / 决定版 / 狂怒世界版」这类标签区分，并在标签内注明对应版本，全文翻译。
- 为上一批的 GameCube/Wii/Wii U 作品补上复刻评测：黄昏公主 HD（Eurogamer/GameSpot/RPG Site）、风之杖 HD（Eurogamer/GameSpot/RPG Site）、御天之剑 HD（Eurogamer/GameSpot）、超级马力欧 3D世界+狂怒世界（Eurogamer）、大神 HD（Eurogamer）、异度神剑 决定版（Eurogamer/GameSpot）。
- 新增《银河战士 生存恐惧》（Metroid Dread，Switch，MC 88，manually-added），评测 IGN / GameSpot / Eurogamer，全部翻译 + 头图。
- 采集注意：Eurogamer 正文边界会误命中文章内图集的 `<nav class="pagination">`，导致长评测被截断（Metroid Dread 只取到前 1/3）；改用「article_body_content 到 article_footer、并截到相关阅读列表之前」的方式重新提取。

## 代码审计与维护优化（2026-11-21）

- 修复 CI 生成物漂移检查：`git diff --exit-code -- src/generated` 移回 `data-check` 的 `generate-data` 之后；原先放在 `site-build`，但该 job 不跑生成，检查永远通过。
- 采集依赖加固：`undici` 列入 devDependencies，代理缺失时直接报错而不是静默直连；4Gamer 用 Node 内置 `TextDecoder('euc-jp')` 替代传递依赖 `iconv-lite`；`decodeHtml` 拒绝越界数字实体，`collect-media-reviews` 删除重复的实体解码实现。
- 合并逻辑收敛为 `src/lib/mergeGames.ts` 一份：`sidebars.ts` 直接复用；删除 `scripts/merge-games.mjs` 和 `merge-games.d.mts`；回归测试改为直接 import 这份 TS（Node 22.6+ 类型擦除）。
- 清理生成物：删除无人读取的 `src/generated/reviews.json`；`games.json` 只保留前台读取的字段（去掉 `sourceSlug`、`versionTitle`、`genre`、`contentStatus`、`translationStatus`、`translationPath`、source 级 `versionSlug`），体积从约 365KB 降到 260KB。
- 采集脚本整理：新增 `scripts/lib/args.mjs`（flag/位置参数）和 `scripts/lib/media-search.mjs`（Bing 解析/标题分词）；`collect-review-links` 只在实际新增链接时改 `content_status` 并保留 `manually-added`，支持 `--dry-run` 且无变化不写文件；`collect-additional-review-links` 删除已不调用的 Bing 死代码并修复 `--dry-run` 被当成媒体名的问题。
- 其他：确定性排序改用 `compareText`；`GameVersions` 按 `sourceSlug + platform` 展示多平台评分；IGN sitemap 缓存加 7 天 TTL；灯箱打开后移入焦点并限制 Tab 循环；`readGameDocuments` 同时排除 `index.mdx`；README/AGENTS 补充 `ffmpeg`、`undici` 和 Node 22.6 说明。
- 验证：`npm run verify`（16 个回归测试通过）与 `npm run build`（Pagefind 索引 222 页）均成功。

## 来源版本与原文链接修正（2026-11-21）

- 根据现有英文源核对 Tony Hawk 2 的 GameSpot 来源：实际讨论 PlayStation 版。保留为 PC/GBA 记录的补充文章，改为 `feature`、清除这些记录中误用的媒体评分，并在中文标签和来源说明中明确实际平台；原文及译文中的原版评分保留并注明适用范围。
- Tony Hawk 3 的 IGN 来源实际讨论 PC 版：PC 记录保留正式评测及评分，GBA 记录改为无评分补充文章；同时确认 GameSpot 来源实际讨论 PS2 版，将 PC/GBA 记录中的该来源改为无评分补充文章。中文标签分别注明 PC、PS2 版。
- Tetris Effect: Connected 记录中的 IGN 来源为 2018 年原版评测：改为无评分补充文章，修正英文源标题，中文标签和来源说明注明原版；不再把原版 8.5 分用于 Connected 记录。
- 修复来源栏裸链接把中文右括号及紧接的分隔点包含进地址的问题：新增 MDX remark 插件，仅修正来源/原文段落中全角括号包围的裸链接，保留 URL 内合法括号、查询参数和显式 Markdown 链接。新增回归测试，并在构建后扫描游戏页面的实际链接。
- TODO 中上述三项具体遗留已处理；这次核对不代表重新审核了全部外部文章。

## Must-Play 重扫与 Wii/GameCube/Wii U 收录（2026-11-28）

- 重扫 PC、Switch、Switch 2、GBA、DS、3DS 的 Must-Play 列表，新增 2 条：`trails-in-the-sky-2nd-chapter`（PC 92）、`resident-evil-2-deluxe-edition`（Switch 2 93）。
- 按用户要求把 GameCube、Wii、Wii U 纳入 Must-Play 扫描范围（PlayStation 5 按用户意愿不扫描）。新增 24 条平台记录，其中 19 个新页面：Super Smash Bros. Brawl、Resident Evil 4 (2005)（GameCube + Wii）、Metroid Prime、Madden NFL 2004/2005、SoulCalibur II、Viewtiful Joe、NFL 2K3、Eternal Darkness、SSX 3、Super Smash Bros. Melee、Tony Hawk's Pro Skater 4、Resident Evil (Remake)、Rogue Squadron II、Super Smash Bros. for Wii U、Rayman Legends、The Wind Waker HD；另有 4 条并入已有页面（Twilight Princess / World of Goo 的 Wii 记录、Tony Hawk 3 的 GameCube 记录、Bayonetta 2 的 Wii U 记录）。
- `collect-metacritic-intersection.mjs` 平台表加入 `gamecube`、`wii`、`wii-u`，并保留不在扫描范围内的平台（当前为 PS5）既有记录，避免重扫时误删。
- 19 个新页面各补 IGN/GameSpot 入口（共 34 篇评测）、英文正文与完整中文译文；GameSpot 正文经 Wayback Machine 快照提取，中文标签标明实际对应版本（RE2 豪华版用 2019 原版评测、RE4 分开 Wii / GameCube、Rayman Legends 的 GameSpot 篇为 PS4 版）。
- `metroid-prime` 与原「重制版」共用页合并：页面同时保留重制版 IGN 10/10 译文和 GameCube 原版 IGN/GameSpot 译文，加回 `<GameVersions>`；`resident-evil-4-2005` 用 `<GameVersions>` 展示 GameCube 96 / Wii 91。
- 验证：`npm run verify` 通过（259 条记录、238 个页面、35 项测试），`git diff --check` 无问题。

## 部署

- GitHub 与 Cloudflare Pages 已连通，Cloudflare 构建命令为 `npm run build`，输出目录为 `build`，Node.js 使用 22.6 或更高版本。
- 图片仍保留在仓库的 `static/img/reviews-webp/`，暂不计划额外的图片代理加速方案。
