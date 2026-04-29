import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';

// GitHub Pages deploy modes (current code uses absolute root paths like `/zh/`,
// so the site needs to be served at root, not /<repo>/):
//   1. User/Org site:  repo named `<owner>.github.io`         → served at `https://<owner>.github.io/`
//   2. Custom domain:  CNAME file in dist + GitHub Pages CNAME → served at `https://your-domain.com/`
// If you must deploy at `/<repo>/` subpath, you also need to add Astro's `base` and
// rewrite all internal hrefs in src/components/*.astro to prefix with `import.meta.env.BASE_URL`.
export default defineConfig({
  site: 'https://llmdex.github.io',
  output: 'static',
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
