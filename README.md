# LLMdex

Open-source LLM × NVIDIA GPU 部署配方手册（中英双语）。

详见 [设计文档](docs/superpowers/specs/2026-04-28-llmdex-design.md)。

## 开发

```bash
pnpm install
pnpm validate   # 校验所有数据 YAML
pnpm test       # 运行单元测试
pnpm dev        # 启动开发服务器
```

## 部署

LLMdex 部署到 **GitHub Pages**。本地构建：

```bash
pnpm install
pnpm validate
pnpm derived
pnpm build  # → dist/
```

CI（`.github/workflows/deploy.yml`）在 push 到 main 时自动构建并部署。**重要：站点必须在域根（`/`）下提供，不能在 `/<repo>/` 子路径下**（内部链接当前用绝对根路径如 `/zh/`）。GitHub Pages 选其一：

| 模式 | repo 命名 | 访问 URL | 备注 |
|---|---|---|---|
| **User/Org site（推荐）** | `<owner>.github.io` | `https://<owner>.github.io/` | 一个账户下只能一个 |
| **Custom domain** | 任意名（如 `llmdex`） | `https://your-domain.com/` | 在 repo Settings → Pages 配 custom domain + DNS CNAME |
| Project site at `/<repo>/` 子路径 | 任意 | 不支持（需重写所有内部链接） | 不要这样部署，会 404 |

一次性配置：
1. GitHub repo Settings → **Pages** → Source 选 **GitHub Actions**
2. 若用 custom domain：在同处填域名 + 配 DNS（A 记录指向 GitHub Pages IPs，或 CNAME 指向 `<owner>.github.io`）
3. （可选）配 secrets `PUBLIC_GISCUS_REPO_ID` / `PUBLIC_GISCUS_CATEGORY_ID` 启用评论区；未配置时评论区不渲染、页面正常
4. 若 owner 不是 `llmdex`：把 `astro.config.mjs` 里的 `site: 'https://llmdex.github.io'` 改成你的实际域名

详见 `docs/launch-checklist.md`。

> 想换主机（Cloudflare Pages / Netlify / Vercel / 自建 VPS）：替换 `.github/workflows/deploy.yml` 即可，build 产物 `dist/` 是纯静态文件兼容所有平台。

### 注意：`pnpm cross-check` 退出码

`pnpm cross-check` 拉 HF `config.json` 与本地 YAML 对照。若某个 `hf_repo` 指向的是旧版本（例如 `MiniMax-M2.5` 仓库实际包含 M2 架构），脚本会报 mismatch 并 exit 1。**这是预期** —— CI 用 `continue-on-error: true` 容忍。本地跑出 exit 1 不阻断 launch；按 `docs/launch-checklist.md` 第 1 步逐条人工核对即可。

## 贡献

见 [docs/contributing.md](docs/contributing.md)。
