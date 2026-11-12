# Dockerfile（Node.js 本番用・マルチステージ・非 root）

ID: 76a63c1e-37e7-4016-b3c9-4ab0f5400906
Revision: 2
Fingerprint: 40eb485e4361c147ae0bb8c84c264be791daf42efc7a090728b24ccdaab6e28d

## 用途
Node.js アプリの本番イメージ。マルチステージ・非 root・tini・ヘルスチェック・本番依存のみ。
- Dockerfile（Node.js 本番用・マルチステージ・非 root）が必要な案件の立ち上げで。
- Node.js アプリの本番イメージ。マルチステージ・非 root・tini・ヘルスチェック・本番依存のみ。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: Dockerfile
- 対象ツールのバージョンを確認する。

## 配置する実装
- Dockerfile.node

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル Dockerfile.node を配置する（Dockerfile）。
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
- ビルド出力が dist/server.js である前提。.dockerignore を必ず用意する。ベースイメージはダイジェスト固定を推奨。
- 実際に docker build → 起動 → ヘルスチェック healthy → 非 root(uid 1000) → SIGTERM で即時停止まで確認済み（Node 22-alpine）。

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
    "path": "scripts/catalog/scaffold-library/Dockerfile.node",
    "commit": null,
    "sha256": "5b767e3d17f201b9fecb171598448d87818206f1e04f3764bbacae9436856cc7",
    "modified": false
  },
  "provenance": [
    {
      "file": "Dockerfile.node",
      "path": "scripts/catalog/scaffold-library/Dockerfile.node",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
