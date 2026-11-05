import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // UI テストは各ファイル先頭の `// @vitest-environment jsdom` で jsdom を使う
    setupFiles: ['tests/ui/setup.ts'],
    // Kotlin / Swift などのコンパイルを伴う言語別テストは、負荷の高い CI でも 5 秒を超えることがある
    testTimeout: 60_000,
  },
});
