// Prefix internal href paths with Astro's configured `base`.
// BASE_URL is `/` when no base set, or `/<repo>/` for project-site GitHub Pages deploys.
// Cast import.meta to any to bypass tsc not knowing about Vite's `env`; Astro/Vite injects
// BASE_URL at build time. Fallback to '/' when running outside Astro/Vite (e.g. unit tests).
const env = (import.meta as { env?: { BASE_URL?: string } }).env;
const BASE = (env?.BASE_URL ?? '/').replace(/\/$/, '');

/** Prefix an absolute path with the site base. Input must start with `/`. */
export function withBase(path: string): string {
  if (!path.startsWith('/')) {
    throw new Error(`withBase: path must start with '/', got: ${path}`);
  }
  return `${BASE}${path}`;
}
