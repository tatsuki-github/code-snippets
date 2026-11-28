import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // クラウド SDK のスニペットは、同梱テスト（*.snippet-test.ts）をそのままルートのテストでも実行する
    include: [...configDefaults.include, 'scripts/catalog/cloud-library/**/*.snippet-test.ts', 'scripts/catalog/stack-library/**/*.snippet-test.ts'],
    // examples/ は独立したプロジェクト（自前の依存が必要）なので、ルートのテストからは除外する
    exclude: [...configDefaults.exclude, 'examples/**', 'e2e/**'],
    // UI テストは各ファイル先頭の `// @vitest-environment jsdom` で jsdom を使う
    setupFiles: ['tests/ui/setup.ts'],
    // Kotlin / Swift などのコンパイルを伴う言語別テストは、負荷の高い CI でも 5 秒を超えることがある
    testTimeout: 60_000,
    // next-intl の ESM は 'next/server' などを拡張子なしで import するので、Node に任せず vitest で変換する（stack-library の i18n）
    server: { deps: { inline: ['next-intl'] } },
  },
});
