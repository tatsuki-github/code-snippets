# locale-qa

SaaSのギリシャ語翻訳レビューの依頼から、JSONのキーとi18next補間の整合性確認を切り出したダミー案件です。 [募集要項](https://www.freelancer.se/projects/saas/native-greek-saas-localization)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/en.json samples/el.json
```

サンプルは欠落キー、余分なキー、補間の回数とエスケープ指定の差を検出します。差分の場所はJSON Pointerで出力します。

キー構成が共通の翻訳辞書と、既定構文の単純なi18next補間を対象にします。翻訳文やHTMLの校正は別工程です。CLIは差分なしで `0`、差分ありで `1`、入力エラーで `2` を返します。 [仕様](https://www.i18next.com/translation-function/interpolation)

変換・検証は `localeAudit` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
