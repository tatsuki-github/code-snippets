# ndjson-stream-import

分割されたUTF-8のJSON Linesを、行のバイト上限を守って逐次読み込みます。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Back-End-Developer-Build-File-Processing-and-Document-Conversion-Service_~022115833135648641782/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

CRLF、末尾に改行がない行、日本語や絵文字を1バイトずつ分割したストリームを読みます。

空行とBOMは拒否します。入力全体の容量、レコード数、トランザクションの境界は利用先で制限します。 [公式仕様](https://jsonlines.org/)

スニペットは `ndjsonStream` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
