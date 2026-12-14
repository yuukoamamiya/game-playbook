# Game Playbook 维护说明

## 仓库用途

个人使用的 Docusaurus 静态网站，把值得留档的游戏和它们的媒体文章整理成一份可检索的档案。每个游戏一个中文页面，汇总 Metacritic 资料、外部评测/评论入口和核对过的中文译文。

网站不使用运行时数据库。主数据、英文来源和中文页面都保存在仓库中，网站构建时生成前台所需的数据文件。

### 收录范围

满足下面任意一条就可以收录，由用户最终判断，拿不准就问，不要自行扩大或缩小：

- Metacritic 带 Must-Play 标记的游戏；
- 用户点名要加的作品，不要求 Must-Play，也不限平台。

`must_play` 只是"已收录"标记，当前恒为 `true`；记录是怎么进来的看 `content_status`，不要用 `must_play` 区分来源。

### 维护原则

- 主数据是唯一事实源：游戏事实只改 `data/metacritic-games.json`，其它地方不要重复维护。
- 用户指令优先于本文件的默认规则；两者冲突时按用户说的做，拿不准先问。
- 不知道的信息留空或填 `null`，不要编造评分、日期或链接。
- 每次改完跑 `npm run verify`，并确认 `src/generated/` 没有意外改动。
- 除非用户明确要求，不自动提交、推送或发布。

## 目录结构

```text
data/metacritic-games.json       主数据：游戏 × 平台记录及 sources
data/game-intros.json            原创中文导语（编辑性介绍；平台/评分/年份等结构化事实仍以主数据为准）
data/confirmed-links.json        人工确认的媒体入口（add-confirmed-links 批量写入用）
src/generated/                   由主数据和英文源生成的前台数据，不手工编辑（games、media-labels、catalog、按 slug 拆分的 versions/<slug>.json、seo/<slug>.json、related/<slug>.json）
src/lib/mergeGames.ts            全站唯一的平台记录合并逻辑（前台、sidebars、SEO 生成共用，回归测试直接测这份 TS）
sidebars.ts                      左侧文档列表：读取 src/generated/games.json，按发售年份分组
src/pages/index.tsx              首页：合并游戏记录、筛选、评分和媒体入口
src/pages/index.module.css       首页样式
src/components/                  可复用 React 组件：ReviewTabs、SeoMeta、GameIndex 等
src/theme/                       Docusaurus 主题组件注册与 swizzle（MDXComponents、LastUpdated、Breadcrumbs）
plugins/                         MDX 编译插件：SEO 元数据、版本表、译文标签裁剪、来源链接、相关游戏
content/reviews/en/              私有英文来源，不会随 docs 发布
docs/games/                      公开的中文游戏页面，每个 slug 一页
docs/about.md                    收录标准、数据来源与译文说明
static/img/reviews-webp/         游戏页面使用的头图
static/img/og/                   评分最高的 50 个页面的 1200×630 OG 裁剪图（其余页面回退到头图）
static/robots.txt                AI 检索爬虫策略与 sitemap 声明
scripts/                         数据校验、生成和仍在使用的采集脚本
scripts/lib/                     公共库：csv、fetch（含代理/超时重试）、images、concurrency、site、game-series/related-games（相关游戏排序）
scripts/archive/                 已完成的一次性迁移/批处理脚本，仅作历史参考，不再运行（check:scripts 会跳过）
.github/workflows/ci.yml         持续集成：data-check（校验+生成+类型+语法+测试）与 site-build（构建+生成物漂移检查）
DESIGN.md                        网站视觉和内容规则
TODO.md                          当前未完成的采集、核对和维护事项
docs/agent-history.md            历史决策记录，不作为当前待办清单
```

## 任务速查

| 要做的事 | 主要改这些 | 相关命令 |
| --- | --- | --- |
| 收录一个 Must-Play 游戏 | `data/metacritic-games.json` + 新建 `docs/games/<slug>.mdx` + 头图 | `node scripts/collect-game-images.mjs`、`npm run verify` |
| 收录用户点名的作品 | 同上，记录设 `content_status: manually-added` | `npm run verify` |
| 给已有游戏加文章入口 | `data/metacritic-games.json` 的 `sources` | `npm run verify` |
| 写原创中文导语 | `data/game-intros.json` | `npm run verify` |
| 采集英文正文 | `content/reviews/en/` | `node scripts/collect-media-reviews.mjs` |
| 翻译进页面 | `docs/games/<slug>.mdx` 里的 `ReviewTab` | `npm run verify` |
| 改首页 / 筛选 / 排序 | `src/pages/index.tsx` 及样式 | `npm run verify` |
| 改 SEO / GEO | `plugins/remark-seo-meta.mjs`、`src/generated/seo/`、`static/robots.txt`、`scripts/build-llms-txt.mjs` | `npm run build`（含 `check-seo`） |
| 改视觉 | `src/css/custom.css`、`DESIGN.md` | `npm run build` |
| 改数据校验或生成逻辑 | `scripts/validate-games-data.mjs`、`scripts/generate-games-data.mjs` | `npm run verify` |

## 数据和内容职责

`data/metacritic-games.json` 是唯一主数据层。一条记录 = 一个游戏在一个平台上的 Metacritic 条目，同一游戏可以有多条平台记录。媒体文章统一放在 `sources` 数组里，不要为某个媒体新增顶层字段。游戏事实（平台、评分、年份、链接）只写在这里，其它地方都不要重复维护。

### 记录字段

| 字段 | 说明 |
| --- | --- |
| `slug` / `platform` | 记录主键（小写连字符 slug + 平台），同一 `slug` 可对应多个平台 |
| `title` | 英文原名，用于比对和显示回退 |
| `metacritic_score` / `release_year` | 显示和排序用，缺失填 `null` |
| `must_play` | 收录标记，当前恒为 `true` |
| `page_slug` | 该记录并入别的共用页面时，指向那个页面的 slug（见下） |
| `metacritic_url` | 只有 `manually-added` 记录允许为空 |
| `content_status` | 来源溯源，仅元数据，不参与前台逻辑 |
| `genre` | Metacritic 类型标签（如 `Action RPG`），只用于相关游戏排序，前台不展示；用 `collect-metacritic-genres.mjs` 补齐 |
| `notes` | 人可读的收录说明（Metacritic 来源页码等） |
| `sources` | 媒体文章入口数组 |

`content_status` 取值：`metacritic-must-play`（Must-Play 扫描直接新增）、`metacritic-filtered`（早期分数筛选遗留）、`links-collected`（已补采集链接）、`manually-added`（手动收录，通常就是用户点名）。历史上按 Metacritic 翻页用的 `page` 字段已移除，页码只保留在 `notes`。

### source 字段

| 字段 | 说明 |
| --- | --- |
| `site` | 稳定小写标识；新增时同步在 `scripts/media-sources.mjs` 的 `mediaLabels` 补显示名，否则校验报错 |
| `kind` | `review`、`essay`、`feature` 或 `score` |
| `language` | 通常 `en`，日文等来源用对应代码 |
| `score` | 0–10，不知道就用 `null`，不要猜 |
| `url` | 文章最终地址 |
| `filter_group` | 可选，仅用于首页筛选分类，不改原始 `site` |

`filter_group` 只标记符合条件的单篇文章，例如确认是学者个人文章时设为 `scholar`；不要因为某家媒体发过一篇学者文章就把该媒体所有文章都归进去。首页按 `filter_group`（存在时）或 `site` 生成筛选项，卡片仍显示原始媒体名。

### 版本处理

- 同一作品因平台升级版、发行版本不同而出现多个 Metacritic 条目时，在并入其他中文页的记录上设 `page_slug` 指向目标页；各条记录保留自己的 `slug`、平台评分和 `sources`。`page_slug` 不得自指；目标页必须有对应文档。若目录只收录某个特定版本，而原版没有独立记录，允许目标页只有文档、没有同 slug 的主记录，但该页必须独立承载此版本内容。禁止重定向链、循环，以及同一 `slug` 的记录指向不同页面；目标页不得又被其他记录重定向。
- 合并语义：同一页多平台记录取最高分、最早发售年，`metacritic_url` 跟随最高分记录（同分保留首条）。合并只实现在 `src/lib/mergeGames.ts`，前台、`sidebars.ts` 和回归测试共用，不要再复制一份。
- 如果列表里只有某个特定版本，其他版本、DLC、重制版、皇家版、加强版或合集的文章，确认相关后可以作为补充来源，但标签或说明里要写明实际对应哪个版本，也不能把补充文章的评分当成当前版本的评分。
- 真正不同的 DLC、资料片或重制作品，不要只凭名字相似就合并；版本关系不明确时先不收。
- 文化评论、设计分析和历史回顾，在明确讨论该作品时可以用 `essay` 或 `feature`。

### 生成物和英文来源

`src/generated/games.json`、`media-labels.json`、`catalog.json` 都是生成文件，改完主数据或英文源后运行 `npm run generate-data`，不要直接编辑。`games.json` 只输出前台真正读取的字段；`catalog.json` 是按页面 slug 合并后的目录（含英文名、描述和可选导语），供 `/docs/games/` 索引页和 `llms.txt` 使用。生成时还会输出按 slug 拆分的 `src/generated/versions/<slug>.json`（版本表）、`seo/<slug>.json`（description、Open Graph 与 JSON-LD）和 `related/<slug>.json`（相关游戏），避免文档页全量引入大 JSON。未翻译的 `<ReviewTab>` 由 `plugins/remark-review-tabs.mjs` 在编译期直接裁剪，无需在客户端再动态请求列表。

英文来源放在 `content/reviews/en/`，只用于翻译、摘要和核对；公开内容放在对应的 `docs/games/<slug>.mdx`。命名约定：新记录统一存为 `content/reviews/en/<slug>/<site>.md`；早期记录的主来源（基本是 IGN）是扁平的 `content/reviews/en/<slug>.md`，保留现状、不要搬迁。同一媒体有多篇时文件名要能区分文章，中文页 frontmatter 的 `source_file` 指向该页实际使用的那份，校验会检查它存在。一个游戏只有一个公开页，多个媒体通过 `ReviewTabs` / `ReviewTab` 切换，同一媒体多篇时为每个标签设唯一 `id`。

### 相关游戏与类型

每页末尾的「相关游戏」由 `scripts/lib/related-games.mjs` 排序：同系列 → 共同的批评语境 → 同类型；没有说得清的关系就不列，不再按同一年份或相近评分凑数。系列由 `scripts/lib/game-series.mjs` 根据英文标题的启发式判断（共享前缀、去掉版本/合集后缀、人名冠名不算系列），标题误判时改那里的规则并补回归测试；「共同批评语境」只认专题/研究文章，并按媒体稀有度加权。`genre` 用来兜底「同类型」，用 `node scripts/collect-metacritic-genres.mjs` 从 Metacritic 详情页的 JSON-LD 补齐（需本地代理），只影响站内排序。

### SEO 与 GEO

- 游戏页的 `description`、`og:*`、`twitter:*` 和 JSON-LD 由 `plugins/remark-seo-meta.mjs` 在编译时从 `src/generated/seo/<slug>.json` 注入，不要在 238 个 MDX 里手工维护这些字段。
- 每页末尾的「相关游戏」由 remark 插件生成；多版本页面的「版本信息」表格由 `plugins/remark-game-versions.mjs` 自动注入（同时兼容已有 `<GameVersions>` 标签）；description、Open Graph 和 JSON-LD 只写入 `<head>`，不在正文里渲染。不要把这些字段复制进 MDX。
- 原创中文导语放在 `data/game-intros.json`，按 `slug` 索引，缺失时页面不额外插入导语。导语是编辑性文字，可以交代作品年代、类型或设计背景；平台、评分、年份等结构化事实仍以主数据为准，不要在这里维护一份可解析的事实表。
- Docusaurus 主题输出单独维护在 `src/theme/`：`LastUpdated` 负责中文「最后更新于」，`DocBreadcrumbs/StructuredData` 负责给面包屑补上站点根和文档库层级，`MDXComponents` 负责把「游戏头图」标记为 LCP eager。
- `static/robots.txt` 显式列出允许的 AI 检索爬虫；`scripts/build-llms-txt.mjs` 在构建后从 `catalog.json` 生成 `build/llms.txt`。
- `og:image` 优先使用 `static/img/og/<slug>.webp`（评分最高的 50 个页面，1200×630），没有裁剪图时回退到 `static/img/reviews-webp/<slug>.webp`。新增高分游戏后跑 `npm run og-images`，不要为 238 页批量生成重复图。
- 修改 SEO 相关代码后跑 `npm run build`，`scripts/check-seo-output.mjs` 会逐页检查 description、og:image、canonical、h1 和 JSON-LD。
- 生产构建在 `docusaurus.config.ts` 里设置了 `DOCUSAURUS_NO_PERSISTENT_CACHE=1`：remark 插件在编译时读取 `src/generated/`，而 Rspack 持久缓存只按 MDX 文件内容判断，主数据更新后它会继续复用旧页面。除非给缓存补上可靠的 buildDependencies 并验证过，不要移除这个开关。

## 常见修改方式

### 收录用户点名的作品

1. 在 `data/metacritic-games.json` 新建记录，`content_status: manually-added`、`must_play: true`；没有 Metacritic 条目时 `metacritic_url` 留空、`metacritic_score` 填 `null`。
2. 从 `docs/games/_template.mdx` 复制出页面，文件名与 `slug` 一致。
3. 补 `sources`（用户给的文章优先）和头图，再翻译。
4. 运行 `npm run verify`。

### 修改游戏和媒体入口

1. 在 `data/metacritic-games.json` 中按 `slug` 和 `platform` 找到记录。
2. 核对文章最终 URL、文章类型、语言、对应作品/版本和评分。
3. 用 `scripts/media-sources.mjs` 的 `addSource` / `hasSource` 或相应采集脚本写入 `sources`，避免重复 URL。
4. 运行数据校验和生成命令。

只做入口时保存并核对 URL 即可，不抓正文；需要翻译时再存英文源并改公开页面。搜索结果页、新闻、攻略、宣传稿和只是顺带提到游戏的文章都不算评测入口。

### 采集英文正文

正文用 `scripts/collect-media-reviews.mjs` 采集到 `content/reviews/en/`，只用于翻译和核对，不进入前台。脚本按站点配置正文边界，已知约束：

- Unwinnable、Aftermath、Rock Paper Shotgun、Eurogamer、Game Studies、The Atlantic 直连会返回 403 或超时，在脚本里标记 `proxy: true`，需要本地代理（v2rayN）在运行。代理地址统一读 `GAME_PLAYBOOK_HTTP_PROXY` / `HTTP_PROXY`，缺省 `http://127.0.0.1:10809`（见 `scripts/lib/fetch.mjs`）。代理走 `undici`（已列入 devDependencies，`npm install` 会装好）；缺失时会直接报错，不再静默直连。
- Unwinnable 对并发请求会返回 Cloudflare 403，用 `--concurrency=1` 串行采集（相关脚本已默认限串行，不要调大）。
- curl 不要加 `--ssl-no-revoke`，该参数会让 Cloudflare 拒绝请求。采集失败会设置非零退出码，CI 会拦。
- IGN 对 undici 的 TLS 指纹返回 403（即使走代理），`collect-ign-reviews.mjs` 因此改用 curl 取页面；正文仍由 `lib/ign-review-render.mjs` 从 `__NEXT_DATA__` 渲染。
- GameSpot 对浏览器 UA 返回 403，`collect-media-reviews.mjs` 的 `gamespot` 站点配置用 `facebookexternalhit/1.1` 取完整页面，正文边界是 WordPress 的 `entry-content` 块。
- curl 加代理仍取不到正文的页面（例如 RPGamer），改用浏览器 MCP（Browser MCP 扩展 + opencode 的 `browsermcp`）读取真实页面后再保存。

同一媒体有多篇文章时，英文源文件名要能区分文章。采集后按「修改中文页面和翻译」把正文翻译进对应 `ReviewTab`。

### 修改中文页面和翻译

复制 `docs/games/_template.mdx` 创建新页面，文件名与数据中的 `slug` 一致。页面只放中文译文、必要的原文链接和页面结构，不粘贴英文原文或个人备注。译文中的裸 `{`、`}` 会被 MDX 当成表达式，改用中文括号或其他写法；不要用 `<http://…>` 自动链接，用普通 Markdown 链接。

来源栏的原文地址也用显式 Markdown 链接（例如 `来源：[IGN](https://www.ign.com/...)`）；不要依赖 `媒体名（裸 URL）· 作者` 的自动识别，它可能把中文右括号和分隔点吞进 URL。既有来源栏由 `plugins/remark-source-links.mjs` 在编译时修正链接边界。

页面 frontmatter 只保留展示和翻译相关字段：`title`、`display_title`、`slug`、`translation_status`、`source_file`。平台、评分、年份等游戏事实以 `data/metacritic-games.json` 为准，不要写进 MDX，避免两处不一致。

文章头图属于游戏页面，不属于某个媒体标签，图片放在 `static/img/reviews-webp/<slug>.webp`，页面级头图和媒体译文分开。

缺少头图时运行 `node scripts/collect-game-images.mjs`。脚本从对应的 Metacritic 游戏页获取图像候选，只补缺失文件，并同步在页面里加头图；已有图片不要用 `--force` 覆盖，除非明确要重新采集。

GameSpot 正文插图放在 `content/reviews/en/<slug>/images/`，统一压成 WebP（最长边 960）并保留英文源里的相对引用；构建和开发服务器启动前，`scripts/sync-review-images.mjs` 会把它们复制到被 git 忽略的 `static/img/reviews-gs/<slug>/`。中文页面用 `<ReviewImage src="/img/reviews-gs/<slug>/gamespot-01.webp" alt={...} group="<slug>-gamespot" />` 引用，组件自带 `loading="lazy"`，点击会打开灯箱，同一 `group` 的图片可用左右方向键或按钮切换。只保留正文内嵌插图，不要重新插入 GameSpot 页尾的截图图库。

### 修改首页或组件

首页数据来自 `src/generated/games.json`，不要在 React 页面里硬编码游戏列表。首页先按平台和媒体筛选平台记录，再按 `slug` 合并为游戏（合并逻辑在 `src/lib/mergeGames.ts`）；媒体名称映射和 `sources` 展示逻辑要同步。要改标签显示、译文识别或页面交互时，看 `src/components/ReviewTabs.tsx` 及相关样式。前台不要直接导入 `scripts/` 下的 `.mjs`。

### 修改左侧文档列表

左侧列表由 `sidebars.ts` 读取 `src/generated/games.json` 生成：年份作为一级分类（新到旧），游戏名作为二级条目（同一年内评分高的在前），不需要给 MDX 加 `sidebar_position`。`page_slug` 合并的多个平台记录只出现一次，年份取其中最早的发售年。文档 id 与文件名一致（`docs` 插件关掉了 `numberPrefixParser`），所以文件名要和 `slug` 保持一致。

### 搜索

搜索用 Pagefind。`npm run build` 在 Docusaurus 构建后调用 `npm run search-index`，从 `build/docs/**/*.html` 的 `<article>` 生成 `build/pagefind/`；导航栏按钮和弹窗由 `docusaurus.config.ts` 的 `headTags` 与 `navbar.items` 注入，只在生产构建出现。

索引是分片的小文件，不要换回生成单个 `search-index.json` 的方案：Cloudflare Pages 单文件上限 25 MiB，旧索引涨到 26 MB 后每次部署都会失败。`npm run start` 下没有搜索框，要试搜索用 `npm run build && npm run serve`。

## 脚本清单

维护流程常用的：

- `validate-games-data.mjs`（`npm run validate-data`）：校验主数据和中文页。未知字段报错，`platform` 有白名单，`page_slug` 检查目标存在且禁自指，`site` 缺 `mediaLabels` 直接报错。
- `generate-games-data.mjs`（`npm run generate-data`）：生成 `src/generated/` 下的前台数据（含 `catalog.json` 与按 slug 拆分的 `versions/`、`seo/`、`related/`）。
- `build-llms-txt.mjs`（`npm run llms-txt`）：从 `catalog.json` 生成 `build/llms.txt`，只在构建后运行。
- `check-seo-output.mjs`（`npm run check-seo`）：构建后逐页检查 description、og:image、canonical、h1 和 JSON-LD，失败时退出码非零。
- `generate-og-images.mjs`（`npm run og-images`）：为评分最高的 50 个页面生成 1200×630 的 WebP OG 裁剪图，写入 `static/img/og/`；`--all` 覆盖全部，`--force` 重新生成。依赖 PATH 中的 `ffmpeg`。
- `check-scripts-syntax.mjs`（`npm run check:scripts`）：检查所有 `.mjs` 脚本语法（跳过 `archive/`）。
- `content-manifest.mjs`、`data-store.mjs`、`media-sources.mjs`：被上述脚本复用的工具模块；改数据结构时看它们。`numberValue` 在 `data-store.mjs`，`>= 0` 有效（0 分保留）。
- `add-confirmed-links.mjs` + `data/confirmed-links.json`：人工确认入口的批量写入；`collect-aftermath/rps/rpgamer/theorist-links.mjs` 已改为 thin wrapper。
- `scripts/lib/`：`csv.mjs`（解析/分词/实体解码/码位排序）、`fetch.mjs`（代理+超时重试）、`images.mjs`（下载转 WebP 回写）、`concurrency.mjs`（限并发/串行）、`args.mjs`（位置参数/flag 解析）、`media-search.mjs`（Bing 结果解析与标题分词）、`site.mjs`（站点 URL、标题和描述常量）。

采集脚本（按需运行，行为各不相同，运行前先看脚本顶部注释确认读什么来源、默认是否写入）。图片脚本依赖 PATH 中的 `ffmpeg`：

- `collect-metacritic-intersection.mjs`：重新扫描 Metacritic Must-Play 列表，需本地代理。
- `collect-metacritic-genres.mjs [--force] [--slug=a,b] [--concurrency=N]`：补全 `genre`（相关游戏的同类型排序用），需本地代理。
- `collect-ign-links.mjs`、`collect-gamespot-links.mjs`：从站点找评测入口，加 `--write` 才写入。
- `collect-review-links.mjs [start] [limit] [--dry-run]`、`collect-additional-review-links.mjs [start] [limit] [sites] [--dry-run]`：批量补通用媒体入口；flag 不再占用位置参数。
- `collect-4gamer-links.mjs [--dry-run] [--slug=...]`：单一媒体的入口补充（串行，改完末尾写一次）。
- `collect-aftermath-links.mjs`、`collect-rps-links.mjs`、`collect-rpgamer-links.mjs`、`collect-theorist-links.mjs`：thin wrapper，实际走 `add-confirmed-links.mjs + data/confirmed-links.json`。
- `collect-media-reviews.mjs [site] [--site=a,b] [--slug=x,y] [--concurrency=N]`：按站点抓英文正文到 `content/reviews/en/`（unwinnable 等强制串行）。
- `collect-ign-reviews.mjs [--force]`：抓 IGN 正文。
- `collect-game-images.mjs [--force] [--concurrency=N]`、`collect-ign-images.mjs [--force]`：补游戏头图。
- `sync-review-images.mjs`：增量同步 `content/reviews/en/*/images` 到 `static/img/reviews-gs/`（只拷图片，源缺失时友好退出）。

`scripts/archive/` 里的脚本已经用过，只作参考，不要在维护流程里运行。

## 验证

修改数据、脚本或网站后至少运行：

```text
npm run verify
git diff --check
```

`npm run verify` 是 `verify:fast` 的别名，依次执行数据校验、生成前台数据、脚本语法检查、类型检查和回归测试。回归测试直接 import `src/lib/mergeGames.ts`，依赖 Node 22.6+ 的类型擦除（脚本已带 `--experimental-strip-types`）。运行后确认 `src/generated/`（含 `catalog.json` 以及 `versions/`、`seo/`、`related/` 按 slug 拆分文件）没有未提交的意外改动（生成物应与主数据保持一致）。只有需要验证完整静态构建或用户明确要求时才运行 `npm run build`；构建产物 `build/` 不提交。本地只改脚本时可用 `npm run verify:fast`（与 `verify` 相同，不含构建）。`npm run build` 在 Docusaurus 构建后还会跑 Pagefind、`llms-txt` 和 `check-seo`，所以 SEO 回归会在完整构建里暴露。

`.github/workflows/ci.yml` 拆为两个 job：`data-check`（校验、生成、生成物漂移检查、类型、语法、测试）先行，`site-build` 跑 `npm run build:ci`（同步插图 + Docusaurus 构建 + Pagefind + llms.txt + SEO 检查，不重复 validate/generate）。漂移检查必须放在 `generate-data` 之后；`site-build` 不跑生成，在那里检查永远不会产生 diff。

## Git 协作约定

- 开始工作前先看 `AGENTS.md`、`README.md`、`DESIGN.md` 和 `git status`。
- 保留工作区已有改动，不用破坏性重置或覆盖方式清理文件。
- 用补丁方式编辑文件；不要把凭据、Cookie、API key、个人隐私或英文正文写进主数据。
- 提交前检查 `git diff --check`、`git status` 和相关 diff。
- 除非用户明确要求，不自动提交、推送或发布；提交时说明改动范围和验证结果。
