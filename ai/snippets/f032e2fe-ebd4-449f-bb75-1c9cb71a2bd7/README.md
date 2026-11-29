# Azure Static Web Apps の SPA フォールバック設定（staticwebapp.config.json）

ID: f032e2fe-ebd4-449f-bb75-1c9cb71a2bd7
Revision: 2
Fingerprint: 78d738e444b5a208da011657e7819760e53ba9fd5d7ed4a2f0b54bcacf04eab3

## 用途
SPA フォールバックと静的資産除外の最小設定。
- 新規プロジェクトで Azure Static Web Apps を設定するとき。
- SPA フォールバックと静的資産除外の最小設定。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること

## 環境と依存
Runtime: universal; SSR: compatible

- Azure Static Web Apps が利用できること。

## 配置する実装
- staticwebapp.config.json

## 導入手順
1. 対象プロジェクトの構成と既存設定を確認する。
2. staticwebapp.config.json を配置し、値を調整する。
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
    "path": "narekomu-ai-help/frontend/public/staticwebapp.config.json",
    "commit": "6d2007b15493db06b04fee77d4f625c7a3490531",
    "sha256": "09757439f67672b2a7aa424e8dbae0e6d4ff2f8fbb0659a5893d90465163c524",
    "modified": false,
    "scannedFrom": "narekomu-ai-help/frontend/public/staticwebapp.config.json"
  },
  "provenance": [
    {
      "file": "staticwebapp.config.json",
      "path": "narekomu-ai-help/frontend/public/staticwebapp.config.json",
      "commit": "6d2007b15493db06b04fee77d4f625c7a3490531",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
