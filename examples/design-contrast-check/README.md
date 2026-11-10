# design-contrast-check

Webのアクセシビリティ改修の公開募集から、色と文字サイズを使う文字コントラスト検査を切り出したダミー案件です。 [募集要項](https://www.upwork.com/freelance-jobs/apply/WCAG-Accessibility-Remediation-Developer_~022118514943500113593/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルは同じグレーでも、16pxの通常文字と24pxの大きな文字で判定が変わることを確認します。単色sRGBの組み合わせを評価し、丸めは表示時だけに行います。CLIは全合格で `0`、基準未満ありで `1`、入力エラーで `2` を返します。 [公式仕様](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

変換・検証を `wcagTextContrast` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
