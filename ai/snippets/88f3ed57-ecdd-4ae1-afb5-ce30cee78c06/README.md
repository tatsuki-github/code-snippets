# 複数の git リポジトリを一括で最新にするスクリプト（ff-only・ログ付き）

ID: 88f3ed57-ecdd-4ae1-afb5-ce30cee78c06
Revision: 2
Fingerprint: e7294ac04c1e2aff5af2101511b395507a0c53cfe74e9bcff88f8d4be87796aa

## 用途
ホーム配下の全 git リポジトリに ff-only の git pull を行い、ログに残す。
- 複数リポジトリを定期的に最新化するとき。

## 適さない場面
- アプリ固有のスキーマ・環境をそのまま流用すること

## 環境と依存
Runtime: node; SSR: compatible

- Bash と必要なコマンドが利用できること。

## 配置する実装
- gitPullAll.sh

## 導入手順
1. 対象環境と既存スキーマ／構成を確認する。
2. gitPullAll.sh を配置し、名前・パスを調整する。
3. example.sh を参考に適用・実行する。

## 使用例
- example.sh

## 調整できる箇所
- 名前・パス・環境変数を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 個別環境との組み合わせは未検証。

## 導入先での確認
- ステージング環境で適用・実行して結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/git-pull-all.sh",
    "commit": null,
    "sha256": "23f0b6192af3351006c413905a9604ba6e3628949cb81aafcfcc0060a0ce5a0e",
    "modified": false,
    "scannedFrom": "scripts/git-pull-all.sh"
  },
  "provenance": [
    {
      "file": "gitPullAll.sh",
      "path": "scripts/git-pull-all.sh",
      "commit": null,
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
