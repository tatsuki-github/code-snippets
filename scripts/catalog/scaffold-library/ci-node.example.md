# ci-node.yml の使い方

1. このファイルを `.github/workflows/ci.yml` として配置する。
2. `package.json` に `lint` / `test` / `build` スクリプトがあることを確認する（無いものは `--if-present` でスキップされる）。
3. Node のバージョン行列（20 / 22）を、案件の対象バージョンに合わせる。
4. リポジトリの Settings → Branches で、このワークフローの `test` ジョブを必須チェックに設定する。
