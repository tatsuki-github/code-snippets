# ユーザー・ロール・権限・セッションのスキーマ（SQL）

ID: 49836df6-4ff0-471e-a901-eaf9019c5600
Revision: 1
Fingerprint: 970770fb478bc00fc2aa7774f2fe844eaf1bb0a69ef26ead510a3fe84fa2a515

## 用途
RBAC 用の users / roles / permissions / sessions と、論理削除に対応した部分ユニークインデックス、実効権限ビュー。
- ユーザー・ロール・権限・セッションのスキーマ（SQL）が必要な案件の立ち上げで。
- RBAC 用の users / roles / permissions / sessions と、論理削除に対応した部分ユニークインデックス、実効権限ビュー。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- rbac_schema.sql

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル rbac_schema.sql を配置する。
3. example.sql を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.sql

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- SQLite で実行確認。PostgreSQL へは末尾の移植メモ（IDENTITY・TIMESTAMPTZ・正規表現・citext）に従って変更する。
- SQLite（node:sqlite）で制約・外部キー・ビュー・論理削除の挙動を実行して確認済み。PostgreSQL では未実行。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.sql の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/rbac_schema.sql",
    "commit": null,
    "sha256": "ab78a0144971f16a6392e771fffc6400265c0671af466d012f55d7aa0913eb8c",
    "modified": false
  },
  "provenance": [
    {
      "file": "rbac_schema.sql",
      "path": "scripts/catalog/scaffold-library/rbac_schema.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
