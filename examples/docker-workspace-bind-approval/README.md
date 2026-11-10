# docker-workspace-bind-approval

解決済みの入力パスがジョブ専用ディレクトリ配下にあるときだけ、読み取り専用マウントを計画します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

候補とルートはホスト側でrealpath相当を実施し、同じ実行ホストの信頼できるディレクトリから渡します。サブマウントも読み取り専用にできるLinux環境を対象にします。 [公式仕様](https://docs.docker.com/engine/storage/bind-mounts/)

スニペットは `dockerWorkspaceBindApproval` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
