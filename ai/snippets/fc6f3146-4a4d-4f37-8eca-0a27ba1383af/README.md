# Vercel Edge Config（機能フラグ・メンテナンス切り替えを再デプロイなしで配る）

ID: fc6f3146-4a4d-4f37-8eca-0a27ba1383af
Revision: 1
Fingerprint: fe8ea3b02ff2cf730975212421fc4f3f4928a3f0eae719b98a6560739e687e6d

## 用途
Vercel Edge Config と項目、読み取り用トークンを作り、接続文字列を sensitive な環境変数 EDGE_CONFIG としてプロジェクトに入れる Terraform モジュール。
- Vercel Edge Config（機能フラグ・メンテナンス切り替えを再デプロイなしで配る）が必要な案件の立ち上げで。
- Vercel Edge Config と項目、読み取り用トークンを作り、接続文字列を sensitive な環境変数 EDGE_CONFIG としてプロジェクトに入れる Terraform モジュール。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: modules/vercel-edge-config/main.tf
- 対象ツールのバージョンを確認する。

## 配置する実装
- vercel-edge-config.tf

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル vercel-edge-config.tf を配置する（modules/vercel-edge-config/main.tf）。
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
    "path": "scripts/catalog/scaffold-library/vercel-edge-config.tf",
    "commit": null,
    "sha256": "993f431372d10861abed40e53b410dc4465faf7d5020cd207679af616bb48016",
    "modified": false
  },
  "provenance": [
    {
      "file": "vercel-edge-config.tf",
      "path": "scripts/catalog/scaffold-library/vercel-edge-config.tf",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
