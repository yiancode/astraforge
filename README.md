# 铸星书院 · Astraforge Academy

易安的 AI 作品集和双语手记。沿着山谷中的石桥进入书院，在塔楼间查看项目、读文章或联系作者。打开静读模式，地图和魔杖会收起，原有页面地址保持不变。

A bilingual Astro portfolio and journal. Explore the academy by mouse, touch or keyboard, or switch to a quiet reading layout. The first release is fully static.

![雨夜石桥与铸星书院入口](apps/web/public/art/arrival.webp)

首页选择「探索书院」，即可从门廊出发，跟着提灯人过桥，抬头看飞龙掠过塔楼，再推门进入星穹大厅。场景使用 Three.js 实时渲染，普通文章和作品页可独立访问。

## 快速开始

使用 Node.js 22.22.1 或更高版本和 pnpm 11。当前仓库使用 pnpm 11.29.1，在 Node.js 26.14.0 上完成本机验证。首次安装需要连接 npm。

```sh
git clone https://github.com/yiancode/astraforge.git
cd astraforge
pnpm install --frozen-lockfile
pnpm dev
```

浏览器打开 [http://127.0.0.1:4321/](http://127.0.0.1:4321/)。开发服务器端口被占用时按终端输出访问。无需账号、数据库、模型密钥或远程字体。站点图片存放在仓库内。

| 命令 | 用途 |
| --- | --- |
| `pnpm check` | Astro 和 TypeScript 类型检查 |
| `pnpm build` | 生成静态 HTML、RSS、sitemap 与资源到 `apps/web/dist/` |
| `pnpm preview` | 在本机预览上一次生产构建 |
| `node --experimental-strip-types --test packages/wand/gestures.test.mjs` | 手势单测 |
| `node --experimental-strip-types --test tests/walk.test.mjs` | 验证不同帧率下的通行、碰撞和折返 |
| `node --experimental-strip-types --test tests/*.test.mjs packages/wand/gestures.test.mjs` | 一并检查飞龙构图与形变、斗篷受力、拱廊、门环、行走与手势 |
| `pnpm test` | 构建后运行桌面与触屏模拟 Chrome 验收，需已安装 Google Chrome |
| `node tests/crossing.mjs` | 构建后在支持 WebGL 2 的 Chrome 里跨桥、进门、转身和折返，录制双端视频 |
| `node tests/performance.mjs` | 使用临时回环地址运行 Lighthouse 首页检查 |
| `node tests/tour.mjs` | 可选交互录屏，需 Chrome 与 Playwright 对应的 FFmpeg |

浏览器测试在独立上下文运行。石桥录屏和报告写入 `.local/nightfall-qa/`，站点回归检查写入该目录的 `regression/`，首页展示录屏写入 `.local/gate-capture/`。测试结束后自动关闭测试服务。录屏若缺少 FFmpeg，可先运行 `pnpm exec playwright install ffmpeg`。手动测试静态输出也可运行 `node tests/serve.mjs`，打开 [本机 43771 端口](http://127.0.0.1:43771/)，按 Ctrl+C 结束。

## 体验

- 选择「探索书院」后加载三维空间。镜头从拱廊转向石桥，沿提灯人的路线向前，在大门前放慢脚步，进入大厅后停下。点「停下」或手动行走即可接管。系统启用减少动态效果时从静止开始。
- 拖动环顾，点击地面前往。桌面端用 W/A/S/D 移动、左右方向键转身，触屏用左下角摇杆移动。靠近桥边会被护栏挡住。大厅里可以转身走回石桥。
- 右上角可开关环境声或打开地图。按 M 打开地图，Esc 逐层返回。可选「直达大厅」跳过行走。三维场景不可用时仍可打开地图或返回首页。
- 书院地图的主书房、炼金工坊、藏书阁和问策厅分别通往个人经历、作品、文章和合作联系。每个入口都可以用键盘访问。
- 点击首页云层，龙会在远处穿云飞过。点空白天空出现微光，双击有双环，1.7 秒内七次有效空白点击会触发烟花。触屏手势保留原生滑动。
- 点击左上星盘可选择魔杖、切换明暗和暂停动效。系统减少动态效果优先。初始静音，左下角开关可开启雨声。
- ⌘K 或 Ctrl+K 打开命令面板，方向键选择，回车执行，Esc 关闭。非编辑区直接输入 `Daybreak` 切换主题，`Summon` 打开搜索。检索本地标题、摘要、栏目、标签、系列和产品描述。
- 铸星日报按文章和案例日期编排，点击目录或箭头切换。行迹之书支持分类、系列、标签和月份筛选。点击封面翻开文章，站内跳转时正文显墨，直接访问即可阅读。
- 偏好和阅读进度仅保存在此设备。文章提供续读和已阅印章。联系页支持复制提纲，再由访客自行选择联系渠道。
- 中文站从 `/` 开始，英文站从 `/en/` 开始。RSS 为 `/rss.xml` 与 `/en/rss.xml`。

## 目录与复用

| 路径 | 作用 |
| --- | --- |
| `site.config.ts` | 作者、渠道、语言、作品顺序、功能开关 |
| `apps/web/src/pages/` | 双语静态路由及 RSS |
| `apps/web/src/components/` | 首页、日报、作品、目录、阅读器与布局 |
| `apps/web/src/world/` | 按需加载的 Three.js 场景、行走与碰撞、门厅、天气、旅人、飞龙与环境声 |
| `apps/web/public/crossing/` | 石桥、城堡、门厅和山谷的 WebP 材质 |
| `apps/web/src/content.config.ts` | MDX 集合与字段校验 |
| `apps/web/src/lib/` | 内容组装、命令面板与偏好管理 |
| `apps/web/src/styles/` | CSS 变量、颜色、排版与公共组件 |
| `packages/theme/` | 中英词典、雨雾与灯火、旅人步态、巨龙飞行和环境音 |
| `packages/wand/` | 独立的 SVG 魔杖、Canvas 粒子与手势判断 |
| `packages/content/` | 公共类型、翻译配对、后续服务契约 |
| `content/` | 文章、作品及履历 |
| `apps/worker/` | 后续服务外壳，当前无路由和定时任务 |
| `tests/` | 端到端回归、预览服务器与本地性能测试 |

新增文章或作品时，在 `content/posts/{zh,en}/` 或 `content/works/{zh,en}/` 按同一文件名成对保存 MDX，并在 `apps/web/public/art/` 增加同名 WebP。参照已有 frontmatter。文章的 `work` 填关联案例的文件名，不含扩展名。构建会检查翻译缺失和关联错误。作品可在 `packages/theme/index.ts` 增加双语别名。更换作者时同步改写履历、示例文章、联系文案、域名和社交链接。

当前仅 `wand` 有可启用的实现。`gallery`、`footprints`、`summaries` 和 `speech` 作为后续能力预留，默认关闭。没有虚拟在线人数、用户追踪、真实模型调用或支付。

## 替换首页场景

横版和竖版分别使用 `apps/web/public/art/arrival.webp`（1672 × 941）与 `arrival-mobile.webp`（898 × 1751）。通过 `Gate.astro` 的 picture 媒体条件切换构图。排版和可聚焦链接由 HTML 提供，动效由独立的透明 Canvas 绘制。替换图片时请保留空桥和天空，避免重复画入行人、巨龙或文字。

1. 在 `apps/web/src/styles/arrival.css` 对齐建筑入口和文字安全区。动态画布与底图在同一容器内缩放。
2. 在 `packages/theme/weather.ts` 用对应原图的像素坐标标出灯火、反光、雾带和烟囱，校正桥面降雨范围。
3. 在 `packages/theme/arrival.ts` 校正石桥的消失点与行走路线，在 `dragon.ts` 校正云层穿行范围。步态和翼膜绘制分别在 `travellers.ts` 和 `flight.ts`。
4. 检查横屏与竖屏下的建筑入口、动效区域和暂停状态。滚离首屏、切换到静读或隐藏标签页都会停止场景重绘。

## 调整过桥镜头

- `portico.ts` 将首页底图和实时天气画布按首帧视锥对齐。出门先向前走，再拐过右侧门柱。近处灯具和石材使用独立的虚焦通道，灯芯放在玻璃内侧，柱子离开视野后释放资源。
- `input.ts` 在飞龙经过时按飞行时间抬头、跟随，窄屏有独立的水平跟拍角度。低头看提灯人和开门按行走距离触发。手动接管会停止自动转向，重新启程时不会回放错过的飞行。
- `life.ts` 将振翼分成胸肩发力、肘腕跟随和翼尖回弹。调整翼膜或尾椎时同步检查 `drakeMaterial.ts` 中的 `hideCoord`，让鳞片、腹甲和翼脉固定在表面。横屏跟拍会拉近镜头，竖屏保留两翼展开的空间。
- `walkers.ts` 沿曲线推算脚印，在摆动期移动鞋底。`wool.ts` 以 1/60 秒的固定步长更新肩披和长袍。修改步态时检查屈膝、靴筒和提灯让路后的衣摆，尤其留意收步时前后两层布料回落的先后顺序。
- `facade.ts` 生成塔楼和九个拱廊开口，`ironwork.ts` 将两面的五金件固定到各自的门扇。`hallWalls.ts` 处理大厅彩窗、炉膛和书架的进深。调整门柱或室内墙体时，从石桥和大厅两个方向检查遮挡。
- `silhouette.ts` 负责去除建筑素材的白底、处理塔楼轮廓并连接两岸。`weather.ts` 的水面和地面反射使用不同的坐标，门洞下方要给镜像相机留出空间。
- `node tests/crossing.mjs` 自动开启网页声效，同时导出浏览器视频和场景合成的 Web Audio 音轨。在 `report.json` 中查看各音轨相对起点及演示结束时间。录制过程不访问麦克风。

## 发布

参考 [Cloudflare Pages 发布说明](docs/cloudflare.md)。公开发布前核对站点域名、案例日期、文章署名、社交账号和素材。使用项目根目录构建，发布目录为 `apps/web/dist`。先在本机测试。运行本项目的构建或测试不会自动发布。

## 授权与来源

源代码采用 [MIT](LICENSE)。`apps/web/public/art/` 和 `apps/web/public/crossing/` 内的场景、道具与插图为本项目生成，随仓库提供，方便在本地运行和预览。个人履历、文章、品牌名与徽记（含 `apps/web/public/seal.svg`）独立于代码许可。搭建个人站点时，请换成自己的内容与标识。

飞龙、行人和魔杖由代码实时绘制。字体来自系统字体栈。第三方依赖沿用各自的许可，详见各包的许可文件及 [GSAP Standard License](https://gsap.com/standard-license/)。

跟随和按压反馈的交互灵感来自 [Marmo](https://marmo.oofy.si/play.html)。本站独立实现图形与交互，未引入参考站的模型、代码或音频。

## 离线看效果

先运行 `pnpm build`，再运行 `node scripts/portable.mjs`。生成的 `.local/deliver/Astraforge-Nightfall.html` 在桌面 Chrome 中直接打开即可浏览。用 `node tests/offline.mjs` 复测文件模式下的主要路径。导出器只用于本项目可信的本地构建结果。

离线版用地址片段保存页码，适合个人预览。浏览器可能会限制文件模式下的复制、存储、来源判断及依赖来源的显墨效果。产品官网和社交链接仍需联网。对外发布请使用 Astro 的 `apps/web/dist/` 产物。

本机本轮验证摘要见 [验收记录](docs/verification.md)。
