# git-lfs-object-audit

Git LFSポインターと実ファイルを照合し、欠損や別オブジェクトを検出します。 [関連分野の公開募集](https://www.freelancer.com/projects/git/github-upload-file-optimization)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

標準3行の拡張なしポインターを対象にします。オブジェクトの取得やGitの設定変更は行いません。 [公式仕様](https://github.com/git-lfs/git-lfs/blob/main/docs/spec.md)

スニペットは `gitLfsObject` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
