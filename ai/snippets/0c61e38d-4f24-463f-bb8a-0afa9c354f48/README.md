# Dockerfile（Python・Node.js のバックエンド）

ID: 0c61e38d-4f24-463f-bb8a-0afa9c354f48
Revision: 2
Fingerprint: cd5f1acb0deb1c7b05f863a5a71db41c2a2906bfe61936060c0662e08805ccae

## 用途
Python バックエンドに Node.js も同梱する Dockerfile。
- 新規プロジェクトで Docker を設定するとき。
- Python バックエンドに Node.js も同梱する Dockerfile。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること

## 環境と依存
Runtime: universal; SSR: compatible

- Docker が利用できること。

## 配置する実装
- Dockerfile

## 導入手順
1. 対象プロジェクトの構成と既存設定を確認する。
2. Dockerfile を配置し、値を調整する。
3. example.md を参考に動作を確認する。

## 使用例
- example.md

## 調整できる箇所
- パス・ポート・環境変数を対象アプリに合わせる。

## 維持すべき動作
- 設定のキー構造を維持する。

## 制約
- 特定プロジェクト向けの値を含む。利用先で必ず見直す。
- ツールのバージョン差異は未検証。

## 導入先での確認
- 設定読み込みと関連コマンドの実行を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-strands-agents/backend/Dockerfile",
    "commit": "eed4731e9edd0b1f66074a37be0218f7018b3d8d",
    "sha256": "4c3d44962a7c1fa7bcec911d9a226d9cf6838ac15c5d4696f83a8757b9058def",
    "modified": false,
    "scannedFrom": "narekomu-ai-strands-agents/backend/Dockerfile"
  },
  "provenance": [
    {
      "file": "Dockerfile",
      "path": "narekomu-ai-strands-agents/backend/Dockerfile",
      "commit": "eed4731e9edd0b1f66074a37be0218f7018b3d8d",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
