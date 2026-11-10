# epub-package-discovery

EPUBのcontainer.xmlからOPFを見つけ、ZIP内にあることとパスの安全性を確認します。 [関連分野の公開募集](https://www.freelancer.com/projects/ebook-design/short-page-book-polished-epub)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

ZIPを展開する前にエントリー一覧を検証します。ZIPの重複名、展開サイズ、OPF自体の妥当性は利用先で別に確認します。 [公式仕様](https://www.w3.org/TR/epub-33/#sec-container-metainf-container.xml)

スニペットは `epubRootfiles` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
