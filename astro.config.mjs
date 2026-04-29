import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';

// GitHub Pages: deploys at https://<owner>.github.io/<repo>/
// Internal hrefs use withBase() helper from src/lib/url.ts to prefix with BASE_URL.
// To deploy at root domain (custom domain or owner.github.io repo), set base: '/' and site accordingly.
export default defineConfig({
  site: 'https://gddezero.github.io',
  base: '/llmdex/',
  output: 'static',
  trailingSlash: 'ignore',
  i18n: {
    defaultLocale: 'zh',
    locales: ['zh', 'en'],
    routing: { prefixDefaultLocale: true },
  },
  integrations: [
    react(),
    tailwind({ applyBaseStyles: false }),
  ],
});
