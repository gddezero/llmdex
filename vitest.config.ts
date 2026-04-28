import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globals: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/lib/**/*.ts', 'scripts/**/*.ts'],
    },
  },
  resolve: {
    alias: {
      '@lib': new URL('./src/lib/', import.meta.url).pathname,
      '@data': new URL('./data/', import.meta.url).pathname,
    },
  },
});
