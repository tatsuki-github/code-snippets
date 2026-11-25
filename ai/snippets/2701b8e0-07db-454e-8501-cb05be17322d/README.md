# pre-commit の設定（秘密情報・大きなファイル・壊れた設定・書式の検査）

ID: 2701b8e0-07db-454e-8501-cb05be17322d
Revision: 1
Fingerprint: 5cc1c70c46ee1b381b5e0a057de9a10aeacbd18e972c077458b65afc85d4796a

## 用途
コミットの前に、秘密情報（gitleaks・秘密鍵）・.env・大きなファイル・YAML / JSON / TOML の誤り・シェル・Terraform・Dockerfile の検査と、TypeScript の型検査を走らせる。
- pre-commit の設定（秘密情報・大きなファイル・壊れた設定・書式の検査）が必要な案件の立ち上げで。
- コミットの前に、秘密情報（gitleaks・秘密鍵）・.env・大きなファイル・YAML / JSON / TOML の誤り・シェル・Terraform・Dockerfile の検査と、TypeScript の型検査を走らせる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: .pre-commit-config.yaml
- 対象ツールのバージョンを確認する。

## 配置する実装
- pre-commit-config.yaml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル pre-commit-config.yaml を配置する（.pre-commit-config.yaml）。
3. example.md を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.md

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- 使わない言語のフックは消す。秘密を一度コミットしたらキーを無効化して作り直す。
- 構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.md の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/pre-commit-config.yaml",
    "commit": null,
    "sha256": "ea824cfea3609527f3d4a070fe3133c6ffc6feff9a97bd056259859608a7bd01",
    "modified": false
  },
  "provenance": [
    {
      "file": "pre-commit-config.yaml",
      "path": "scripts/catalog/scaffold-library/pre-commit-config.yaml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
