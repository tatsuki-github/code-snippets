# Azure Static Web Apps のルーティング設定（認証・ロール・リダイレクト・ヘッダー）

ID: f753a336-49a9-4d96-819b-eb4b456371d1
Revision: 2
Fingerprint: 8f3f097d52623bdefb7862b9ce05936bc5664a180c14ecfcb164d459dcb43794

## 用途
SPA のフォールバックとヘッダーを定義する Azure Static Web Apps 設定。
- 新規プロジェクトで Azure Static Web Apps を設定するとき。
- SPA のフォールバックとヘッダーを定義する Azure Static Web Apps 設定。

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
    "path": "narekomu-ai-agent-studio/frontend/public/staticwebapp.config.json",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "29a322b2030aeda229dec883426bf007e3917d4696e6e3f1a80e6fb0e04e6147",
    "modified": false,
    "scannedFrom": "narekomu-ai-agent-studio/frontend/public/staticwebapp.config.json"
  },
  "provenance": [
    {
      "file": "staticwebapp.config.json",
      "path": "narekomu-ai-agent-studio/frontend/public/staticwebapp.config.json",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
