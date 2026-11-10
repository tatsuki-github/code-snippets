# oci-blob-descriptor-verify

展開前の実バイトをOCI descriptorのサイズとSHA-256に照合します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

取得時点でも上限を適用します。レイヤーの場合は配布された圧縮バイト列に対して検証します。 [公式仕様](https://github.com/opencontainers/image-spec/blob/main/descriptor.md)

スニペットは `ociBlobDescriptorVerify` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
