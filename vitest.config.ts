import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // UI テストは各ファイル先頭の `// @vitest-environment jsdom` で jsdom を使う
    setupFiles: ['tests/ui/setup.ts'],
  },
});
