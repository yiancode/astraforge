# Cloudflare Pages 静态发布

首版无需部署 `apps/worker`。所有命令均从仓库根目录执行。域名用于 RSS、canonical、语言切换标记和分享图片。请将下面的示例地址换成自己的正式域名。

```sh
pnpm install --frozen-lockfile
pnpm check
SITE_URL=https://example.com pnpm build
pnpm test
```

## 从本机上传

1. 在 Cloudflare 账户中确认目标项目属于自己的账号。若新建 Pages 项目，请先决定是否需要日后通过 Git 自动构建。直接上传项目不能原地切换成 Git 集成。
2. 在 Pages 的直接上传界面选择 **apps/web/dist** 目录的内容，确认顶层存在 `index.html` 和 `_astro/`。只上传本次构建产物。
3. 使用 Wrangler 时，先运行 `pnpm dlx wrangler login`，再运行 `pnpm dlx wrangler pages deploy apps/web/dist --project-name YOUR_PAGES_PROJECT --branch preview`。先核对 preview 不是目标项目的生产分支。生产发布时明确指定已核实的生产分支。
4. 打开返回的预览域名，检查中英文首页、作品、两篇文章、RSS 和 sitemap。核对正式发布使用的 `SITE_URL` 后再进行生产发布。

## Git 集成的构建设置

若使用 Pages 的 Git 集成，在授权发布后连接对应仓库。根目录保留仓库根，构建命令使用 `pnpm build`，输出目录填 `apps/web/dist`。可在构建环境中设置 `NODE_VERSION`、`PNPM_VERSION` 和 `SITE_URL`。本项目没有 GitHub Actions 工作流。开启 Git 集成会由 Cloudflare 根据分支设置触发构建。

Cloudflare 的新站点指南还提供 Workers Static Assets 方式。本项目的静态产物保留 Pages 兼容性。若账户没有新建 Pages 的入口，先核对可用方案，再决定是否变更托管目标。

- [Cloudflare Pages 直接上传](https://developers.cloudflare.com/pages/get-started/direct-upload/)
- [Cloudflare 构建镜像与版本](https://developers.cloudflare.com/pages/configuration/build-image/)
- [Astro 与 Cloudflare](https://developers.cloudflare.com/pages/framework-guides/deploy-an-astro-site/)
