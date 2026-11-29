# Vite + React の設定（vite.config）

ID: 488c5a51-2e28-492c-9c99-817f7f7a8851
Revision: 2
Fingerprint: 92091ba42f2062c9580c53f16977a1dbb2c5cf58533a230079cdda95c3e27c74

## 用途
React + Vite の設定（API プロキシ・ビルド出力）の雛形。
- 新規プロジェクトで Vite を設定するとき。
- React + Vite の設定（API プロキシ・ビルド出力）の雛形。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること

## 環境と依存
Runtime: universal; SSR: compatible
- vite: 対応バージョン未確認 (runtime) 元コードに依存。
- @vitejs/plugin-react: 対応バージョン未確認 (runtime) 元コードに依存。
- Vite が利用できること。

## 配置する実装
- vite.config.ts

## 導入手順
1. 対象プロジェクトの構成と既存設定を確認する。
2. vite.config.ts を配置し、値を調整する。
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
    "path": "narekomu-ai-agent-studio/frontend/vite.config.ts",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "ecad6f81312b7c8354beec2c84a15b7ccaeb5d0e80f20fa152ffce1ecc8e59cf",
    "modified": false,
    "scannedFrom": "narekomu-ai-agent-studio/frontend/vite.config.ts"
  },
  "provenance": [
    {
      "file": "vite.config.ts",
      "path": "narekomu-ai-agent-studio/frontend/vite.config.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
