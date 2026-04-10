import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    exclude: ['_legacy/**', 'node_modules/**'],
  },
  resolve: {
    alias: {
      '@tryvienna/sdk': path.resolve(__dirname, 'node_modules/@tryvienna/sdk/dist/index.js'),
    },
  },
});
