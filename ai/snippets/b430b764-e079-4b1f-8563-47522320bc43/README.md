# ESLint のフラット設定（React + TypeScript）

ID: b430b764-e079-4b1f-8563-47522320bc43
Revision: 2
Fingerprint: f13b2d1aedf74130c57d8bf150bec4aaed4449a1c58f2d32fbf9ee18a5dd1f34

## 用途
React・TypeScript 向けの ESLint flat config。
- 新規プロジェクトで ESLint を設定するとき。
- React・TypeScript 向けの ESLint flat config。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること

## 環境と依存
Runtime: universal; SSR: compatible
- @eslint/js: 対応バージョン未確認 (runtime) 元コードに依存。
- globals: 対応バージョン未確認 (runtime) 元コードに依存。
- eslint-plugin-react-hooks: 対応バージョン未確認 (runtime) 元コードに依存。
- eslint-plugin-react-refresh: 対応バージョン未確認 (runtime) 元コードに依存。
- typescript-eslint: 対応バージョン未確認 (runtime) 元コードに依存。
- ESLint が利用できること。

## 配置する実装
- eslint.config.js

## 導入手順
1. 対象プロジェクトの構成と既存設定を確認する。
2. eslint.config.js を配置し、値を調整する。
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
    "path": "narekomu-ai-agent-studio/frontend/eslint.config.js",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "dc00c7db700d03834d04a172ea709593ae5ef1bc750eb55dfc521a60d9e1baa0",
    "modified": false,
    "scannedFrom": "narekomu-ai-agent-studio/frontend/eslint.config.js"
  },
  "provenance": [
    {
      "file": "eslint.config.js",
      "path": "narekomu-ai-agent-studio/frontend/eslint.config.js",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
