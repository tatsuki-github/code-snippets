# Tailwind CSS の設定（色・フォント・アニメーションの拡張）

ID: 17b89901-adcc-470d-aaa3-f6cd04d801f8
Revision: 2
Fingerprint: b95493b642e3c2edbfac40b9518674d24f5965235c6e99c3396d0c8048141bb5

## 用途
テーマ拡張を含む Tailwind 設定の雛形。
- 新規プロジェクトで Tailwind CSS を設定するとき。
- テーマ拡張を含む Tailwind 設定の雛形。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること

## 環境と依存
Runtime: universal; SSR: compatible

- Tailwind CSS が利用できること。

## 配置する実装
- tailwind.config.js

## 導入手順
1. 対象プロジェクトの構成と既存設定を確認する。
2. tailwind.config.js を配置し、値を調整する。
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
    "path": "narekomu-ai-agent-studio/frontend/tailwind.config.js",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "9f668e4672f67076ac95f0c1b1ff41de271c981fff76dce0b83776beb2d3b636",
    "modified": false,
    "scannedFrom": "narekomu-ai-agent-studio/frontend/tailwind.config.js"
  },
  "provenance": [
    {
      "file": "tailwind.config.js",
      "path": "narekomu-ai-agent-studio/frontend/tailwind.config.js",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
