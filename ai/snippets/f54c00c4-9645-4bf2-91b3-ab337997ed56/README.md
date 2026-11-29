# Vitest の設定（jsdom・React Testing Library・セットアップ）

ID: f54c00c4-9645-4bf2-91b3-ab337997ed56
Revision: 3
Fingerprint: 3b0971ca986a998e90e4e3d07288b4b48f85669b6d779f1d1581ebebfdd2cdbd

## 用途
jsdom 環境で React を試験する Vitest 設定。
- 新規プロジェクトで Vitest を設定するとき。
- jsdom 環境で React を試験する Vitest 設定。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること

## 環境と依存
Runtime: node; SSR: compatible
- path: 対応バージョン未確認 (runtime) 元コードに依存。
- url: 対応バージョン未確認 (runtime) 元コードに依存。
- vitest: 対応バージョン未確認 (runtime) 元コードに依存。
- @vitejs/plugin-react: 対応バージョン未確認 (runtime) 元コードに依存。
- Vitest が利用できること。

## 配置する実装
- vitest.config.ts

## 導入手順
1. 対象プロジェクトの構成と既存設定を確認する。
2. vitest.config.ts を配置し、値を調整する。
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
    "path": "narekomu-ai-agent-studio/frontend/vitest.config.ts",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "a1d52b8b37f7e2274bb61a51bec6e7aebc897170de7a3051babc25223ed59247",
    "modified": false,
    "scannedFrom": "narekomu-ai-agent-studio/frontend/vitest.config.ts"
  },
  "provenance": [
    {
      "file": "vitest.config.ts",
      "path": "narekomu-ai-agent-studio/frontend/vitest.config.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
