# GitHub Actions: Cloudflare Pages へのデプロイ（本番/プレビュー）

ID: 240ef799-82b4-4b8b-8f5e-d2d9b58b2eac
Revision: 1
Fingerprint: d0d82534efa436c9e80f748d720ad7e085d43addb5a8f6076fa2d9e206e44481

## 用途
main へ push で本番、PR でプレビューへデプロイ。フォーク PR は除外し、ブランチ名は環境変数経由で渡す。
- GitHub Actions: Cloudflare Pages へのデプロイ（本番/プレビュー）が必要な案件の立ち上げで。
- main へ push で本番、PR でプレビューへデプロイ。フォーク PR は除外し、ブランチ名は環境変数経由で渡す。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: .github/workflows/deploy.yml
- 対象ツールのバージョンを確認する。

## 配置する実装
- deploy-cloudflare.yml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル deploy-cloudflare.yml を配置する（.github/workflows/deploy.yml）。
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
- API トークンは Pages 編集のみのスコープに絞る。実際のデプロイは未確認（構造と安全設定を静的に検証）。
- YAML 構造・フォーク除外・コマンドインジェクション対策を静的テストで確認済み。実デプロイは未確認。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.md の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/deploy-cloudflare.yml",
    "commit": null,
    "sha256": "f1b539db4afad2b88727f2ac670f52e4475449b454ef395d02305fbbcaab2d2a",
    "modified": false
  },
  "provenance": [
    {
      "file": "deploy-cloudflare.yml",
      "path": "scripts/catalog/scaffold-library/deploy-cloudflare.yml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
