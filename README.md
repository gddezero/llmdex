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

LLMdex 部署到 Cloudflare Pages。本地构建：

```bash
pnpm install
pnpm validate
pnpm derived
pnpm build  # → dist/
```

CI（`.github/workflows/deploy.yml`）在 push 到 main 时自动构建并部署。需要的 secrets：

- `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`
- `PUBLIC_GISCUS_REPO_ID`、`PUBLIC_GISCUS_CATEGORY_ID`（可选，未配置时评论区不可用但页面正常）

详见 `docs/launch-checklist.md`。

## 贡献

见 [docs/contributing.md](docs/contributing.md)。
