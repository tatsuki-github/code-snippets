import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // クラウド SDK のスニペットは、同梱テスト（*.snippet-test.ts）をそのままルートのテストでも実行する
    include: [...configDefaults.include, 'scripts/catalog/cloud-library/**/*.snippet-test.ts'],
    // examples/ は独立したプロジェクト（自前の依存が必要）なので、ルートのテストからは除外する
    exclude: [...configDefaults.exclude, 'examples/**', 'e2e/**'],
    // UI テストは各ファイル先頭の `// @vitest-environment jsdom` で jsdom を使う
    setupFiles: ['tests/ui/setup.ts'],
    // Kotlin / Swift などのコンパイルを伴う言語別テストは、負荷の高い CI でも 5 秒を超えることがある
    testTimeout: 60_000,
  },
});
