# sandbox-archive-extraction-manifest

アーカイブの相対パス、ファイル型、重複、展開サイズを検査し、展開可能な項目だけを計画します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

実行側でも展開バイト数を計測し、空の専用ディレクトリでパスを安全に開きます。PAXなどの拡張を解決した後のメタデータを使います。 [公式仕様](https://www.gnu.org/software/tar/manual/html_node/Security.html)

スニペットは `sandboxArchiveExtractionManifest` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
