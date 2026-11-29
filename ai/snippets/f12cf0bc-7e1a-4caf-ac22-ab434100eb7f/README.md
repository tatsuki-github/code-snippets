# GitHub Actions でデータ（JSON・CSV など）を検証するワークフロー

ID: f12cf0bc-7e1a-4caf-ac22-ab434100eb7f
Revision: 2
Fingerprint: e826ee7161d059b42daa68c06270bcfd61c8633b7499e83e860a345472730d1d

## 用途
データ検証スクリプトを PR で実行するワークフロー。
- 新規プロジェクトで GitHub Actions を設定するとき。
- データ検証スクリプトを PR で実行するワークフロー。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること

## 環境と依存
Runtime: universal; SSR: compatible

- GitHub Actions が利用できること。

## 配置する実装
- data-validation.yml

## 導入手順
1. 対象プロジェクトの構成と既存設定を確認する。
2. data-validation.yml を配置し、値を調整する。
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
    "path": "Desktop/INBOX/.github/workflows/data-validation.yml",
    "commit": "ff75d8c1e077a39de0a66300334d519d723d1198",
    "sha256": "3e40e421adff0cbb10090c65aefa8ffb81ae65ac834e4b3bdcfcac3cbfb4d4e2",
    "modified": false,
    "scannedFrom": "Desktop/INBOX/.github/workflows/data-validation.yml"
  },
  "provenance": [
    {
      "file": "data-validation.yml",
      "path": "Desktop/INBOX/.github/workflows/data-validation.yml",
      "commit": "ff75d8c1e077a39de0a66300334d519d723d1198",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
