# ローカルの Redis の中身を全部消すスクリプト（開発専用）

ID: 6fb0f5a5-a733-4108-a65c-121a6f87855f
Revision: 2
Fingerprint: 0498bb1625bc723cee6bb678c104b9a8caa7fe10486135a0106483c2a01865ee

## 用途
ローカルの Docker 上の Redis コンテナを探して FLUSHALL する。
- ローカル開発で Redis の状態を初期化するとき。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有のスキーマ・環境をそのまま流用すること

## 環境と依存
Runtime: node; SSR: compatible

- Bash と必要なコマンドが利用できること。

## 配置する実装
- flushLocalRedis.sh

## 導入手順
1. 対象環境と既存スキーマ／構成を確認する。
2. flushLocalRedis.sh を配置し、名前・パスを調整する。
3. example.sh を参考に適用・実行する。

## 使用例
- example.sh

## 調整できる箇所
- 名前・パス・環境変数を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 本番では絶対に使用しない。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- ステージング環境で適用・実行して結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-auth/backend/flush-redis.sh",
    "commit": "9434a46f6f6b1c69b6d5ce6587f9085d906d5127",
    "sha256": "c813a6e55477e06021c33e9083ffd6266588afa635ad47ad0e98bfef94b9022f",
    "modified": false,
    "scannedFrom": "narekomu-ai-auth/backend/flush-redis.sh"
  },
  "provenance": [
    {
      "file": "flushLocalRedis.sh",
      "path": "narekomu-ai-auth/backend/flush-redis.sh",
      "commit": "9434a46f6f6b1c69b6d5ce6587f9085d906d5127",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
