# docker-isolated-job-argv

固定ダイジェストの許可済みイメージを、ネットワークなし・非root・読み取り専用・リソース上限付きで起動する引数を作ります。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

Linuxコンテナ用です。ホストのDockerソケット、追加マウント、ポート公開は渡しません。信頼できないコードを実行する場合は専用VMや別の隔離ランタイムで動かします。 [公式仕様](https://docs.docker.com/engine/containers/run/)

スニペットは `dockerIsolatedJobArgv` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
