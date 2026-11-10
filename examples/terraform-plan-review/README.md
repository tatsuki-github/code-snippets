# terraform-plan-review

TerraformとCI/CDを構築する公開募集から、planを適用前にレビューへ回す部分を切り出したダミー案件です。 [募集要項](https://www.freelancer.com/projects/devops/end-to-end-devops-pipeline-build)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルは更新を通過させ、置換・削除・管理解除をレビュー対象として列挙します。実運用では `terraform show -json <PLAN FILE>` の出力を入力にします。CLIはこの検査の通過で `0`、要レビューで `1`、入力エラーで `2` を返します。 [公式仕様](https://developer.hashicorp.com/terraform/internals/json-format)

変換・検証を `terraformPlanGate` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
