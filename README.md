# Playbook / 游戏档案

给自己留的一份游戏档案。把值得记住的游戏收进来，一个游戏一页：上面是 Metacritic 的资料和外部评测入口，下面是核对过的中文译文。收录的要么是 Metacritic 的 Must-Play，要么是自己想留的。

内容其实是三层：`data/metacritic-games.json` 是唯一的事实来源（游戏、平台、评分、媒体链接都在这），`content/reviews/en/` 放翻译用的英文原文，`docs/games/` 是发出去的中文页面。首页和搜索要用的数据在构建时从这几层生成，网站本身没有数据库。

## 本地跑起来

需要 Node.js 22.6 或更高版本（回归测试直接跑 TypeScript 源文件，依赖 Node 的类型擦除）。采集脚本需要访问国外站点时，通过 devDependencies 里的 `undici` 走本地代理；更新头图或评测插图还需要 PATH 里有 `ffmpeg`（用于转 WebP）。

```bash
npm install
npm run start
```

浏览器打开终端里给出的地址就能预览，改文件会热更新。搜索索引由 Pagefind 在 `npm run build` 生成，`npm run start` 下没有搜索框；要试搜索先构建，再 `npm run serve`。

改完数据、脚本或页面，记得验一遍：

```bash
npm run verify
```

它会依次检查数据、重新生成前台数据、检查脚本语法、类型和回归测试。要验证完整静态构建再跑 `npm run build`（产物在 `build/`，不提交）。构建还会生成 `build/llms.txt`，并逐页检查 description、og:image、canonical、h1 和 JSON-LD；`verify:fast` 与 `verify` 相同（不含构建）；CI 另有 `build:ci`（同步插图 + 构建 + 索引 + llms.txt + SEO 检查，不重复校验/生成）。

## 目录里都有什么

- `data/` — 主数据，所有游戏事实都只在这维护（人工确认入口另有 `data/confirmed-links.json`，原创中文导语在 `data/game-intros.json`）
- `content/reviews/en/` — 英文原文，只用来翻译核对，不会发布
- `docs/games/` — 中文游戏页面，一个游戏一页，页内按媒体切换译文
- `static/img/reviews-webp/` — 页面头图
- `static/img/og/` — 评分最高 50 个页面的 1200×630 OG 裁剪图，其余页面回退到头图；用 `npm run og-images` 生成
- `scripts/` — 校验、生成和采集脚本，`scripts/lib/` 是采集公共库，`scripts/archive/` 里是已经用过的一次性脚本
- `src/lib/mergeGames.ts` — 平台记录合并（最高分/最早年/最高分 URL），首页、侧边栏、SEO 生成和回归测试共用这一份
- `src/generated/` — 构建时生成的 `games.json`、`catalog.json`，以及按页拆分的 `versions/`、`reviews/`、`seo/`、`related/`；版本表、SEO 元数据和相关游戏都从这里读取，避免文档页全量引入大 JSON
- `plugins/` — MDX 编译插件：SEO 元数据、版本表、来源链接、相关游戏
- `AGENTS.md` — 字段含义、日常维护步骤和协作约定（要动这个仓库，先读它）
- `DESIGN.md` / `TODO.md` — 视觉规则 / 待办

## 部署

推送到 GitHub 后交给 Cloudflare Pages 构建，配置：

- Build command：`npm run build`
- Build output directory：`build`
- Node.js：`22.6` 或更高

`npm run build` 在 Docusaurus 构建后接着跑 Pagefind，把搜索索引写进 `build/pagefind/`。Pagefind 的索引是分片的，单个文件很小，不会撞上 Cloudflare Pages 25 MiB 的单文件上限（旧的单文件索引到 26 MB 就超过上限、部署失败）。索引只收 `build/docs/**/*.html` 里 `<article>` 的内容。

站点地址默认是 `https://game-playbook.amamiyayuuko.com`，canonical、sitemap 和分享卡片都用它。换域名或构建预览时，用环境变量 `SITE_URL` 覆盖即可。
