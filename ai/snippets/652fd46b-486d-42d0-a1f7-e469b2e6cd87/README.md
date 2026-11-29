# Dockerfile（Node.js のフロントエンド・ビルドして配信）

ID: 652fd46b-486d-42d0-a1f7-e469b2e6cd87
Revision: 2
Fingerprint: 44adb09e551715e36afb5432cca958b1227d1b9568047850b5b16a95931dbccb

## 用途
フロントエンドをビルドして配信する Dockerfile。
- 新規プロジェクトで Docker を設定するとき。
- フロントエンドをビルドして配信する Dockerfile。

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
    "path": "narekomu-ai-strands-agents/frontend/Dockerfile",
    "commit": "eed4731e9edd0b1f66074a37be0218f7018b3d8d",
    "sha256": "595a0d67cf3b667c8bfbdc07ee76076d2d144b3d1d6163da82b1fcdddf626448",
    "modified": false,
    "scannedFrom": "narekomu-ai-strands-agents/frontend/Dockerfile"
  },
  "provenance": [
    {
      "file": "Dockerfile",
      "path": "narekomu-ai-strands-agents/frontend/Dockerfile",
      "commit": "eed4731e9edd0b1f66074a37be0218f7018b3d8d",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
