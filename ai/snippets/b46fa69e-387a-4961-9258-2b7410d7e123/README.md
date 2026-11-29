# GitHub Actions で Claude Code を動かすワークフロー

ID: b46fa69e-387a-4961-9258-2b7410d7e123
Revision: 2
Fingerprint: 1d4d5b58d2c51b56a1d73a369ae140bc56f6f547cc89c51953dde12c7c0d1618

## 用途
Issue・PR のコメントから Claude Code を起動するワークフロー。
- 新規プロジェクトで GitHub Actions を設定するとき。
- Issue・PR のコメントから Claude Code を起動するワークフロー。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること

## 環境と依存
Runtime: universal; SSR: compatible

- GitHub Actions が利用できること。

## 配置する実装
- claude.yml

## 導入手順
1. 対象プロジェクトの構成と既存設定を確認する。
2. claude.yml を配置し、値を調整する。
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
    "path": "narekomu-ai-strands-agents/backend/e-gov-law-mcp/.github/workflows/claude.yml",
    "commit": "eed4731e9edd0b1f66074a37be0218f7018b3d8d",
    "sha256": "805abf557fe6177490824dbdcd7baa7db466291bfca7344258fffc36aa1187d0",
    "modified": false,
    "scannedFrom": "narekomu-ai-strands-agents/backend/e-gov-law-mcp/.github/workflows/claude.yml"
  },
  "provenance": [
    {
      "file": "claude.yml",
      "path": "narekomu-ai-strands-agents/backend/e-gov-law-mcp/.github/workflows/claude.yml",
      "commit": "eed4731e9edd0b1f66074a37be0218f7018b3d8d",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
