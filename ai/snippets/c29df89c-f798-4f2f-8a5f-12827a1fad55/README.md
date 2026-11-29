# Vercel ファイアウォール（レート制限・攻撃パスの遮断・IP 遮断・OWASP）

ID: c29df89c-f798-4f2f-8a5f-12827a1fad55
Revision: 1
Fingerprint: 5dfafecdbadf672688f00529110bc4bf865cdcf81c15a0963e1c87dc26701b63

## 用途
Vercel のファイアウォール設定（API・ログインの IP ごとのレート制限、.env・.git・wp-admin などの遮断、IP の遮断、任意で OWASP のマネージドルール）を作る Terraform モジュール。
- Vercel ファイアウォール（レート制限・攻撃パスの遮断・IP 遮断・OWASP）が必要な案件の立ち上げで。
- Vercel のファイアウォール設定（API・ログインの IP ごとのレート制限、.env・.git・wp-admin などの遮断、IP の遮断、任意で OWASP のマネージドルール）を作る Terraform モジュール。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: modules/vercel-firewall/main.tf
- 対象ツールのバージョンを確認する。

## 配置する実装
- vercel-firewall.tf

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル vercel-firewall.tf を配置する（modules/vercel-firewall/main.tf）。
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
- 適用前に terraform plan で作成・変更・削除されるものを確認する。API トークンは必要な権限だけに絞る。state には秘密情報が残るため、リモートバックエンドに暗号化して置く。
- 構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（vercel 5.4.0 と 5.27.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。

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
    "path": "scripts/catalog/scaffold-library/vercel-firewall.tf",
    "commit": null,
    "sha256": "3d7aba84430a440f78dcfe79c0a744060626bfbdded7c10946c5e05ad9e61eb8",
    "modified": false
  },
  "provenance": [
    {
      "file": "vercel-firewall.tf",
      "path": "scripts/catalog/scaffold-library/vercel-firewall.tf",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
