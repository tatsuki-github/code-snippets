# Cloudflare WAF（管理画面の IP 制限・国の遮断・攻撃パスの遮断・ログイン/API のレート制限）

ID: 4b2111e3-3f53-47e0-a2dc-4e2f5fa14463
Revision: 1
Fingerprint: 0e05d5a43bc1da476732ed1f4db9055f07db6053b918493e63cc02b62f40dab5

## 用途
Cloudflare のカスタムルール（管理画面を許可 IP だけに・国単位の遮断・.env や wp-login などの攻撃パスの遮断）と、ログイン・API への IP ごとのレート制限を作る Terraform モジュール。
- Cloudflare WAF（管理画面の IP 制限・国の遮断・攻撃パスの遮断・ログイン/API のレート制限）が必要な案件の立ち上げで。
- Cloudflare のカスタムルール（管理画面を許可 IP だけに・国単位の遮断・.env や wp-login などの攻撃パスの遮断）と、ログイン・API への IP ごとのレート制限を作る Terraform モジュール。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: modules/cloudflare-waf/main.tf
- 対象ツールのバージョンを確認する。

## 配置する実装
- cloudflare-waf.tf

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル cloudflare-waf.tf を配置する（modules/cloudflare-waf/main.tf）。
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
- 構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（cloudflare 5.14.0 と 5.29.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。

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
    "path": "scripts/catalog/scaffold-library/cloudflare-waf.tf",
    "commit": null,
    "sha256": "2e321ec39947d4727a6fab990ea12103b77c641d67d254464b743884108833b2",
    "modified": false
  },
  "provenance": [
    {
      "file": "cloudflare-waf.tf",
      "path": "scripts/catalog/scaffold-library/cloudflare-waf.tf",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
