# wbs_rollup

ID: 8178495b-7b9e-48bf-b0a2-81f316a3bb40
Revision: 1
Fingerprint: 7aee162f1adc5a155ae3d8ec1ea10e48b9e241efc0dd7639b48fa1523f13a9c8

## 用途
Markdown表で書いたWBSを読み込み、機能軸・工程軸で工数を集計する。
- wbs_rollup.py の処理を他プロジェクトで再利用するとき。
- Markdown表で書いたWBSを読み込み、機能軸・工程軸で工数を集計する。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- re: 対応バージョン未確認 (runtime) 元コードに依存。
- sys: 対応バージョン未確認 (runtime) 元コードに依存。
- collections: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- wbs_rollup.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル wbs_rollup.py を配置し、import/パスを調整する。
3. example.py を参考に呼び出す。

## 使用例
- example.py

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "KC-Skills-Library-main/.agents/skills/wbs-md/scripts/wbs_rollup.py",
    "commit": null,
    "sha256": "e8c7c239886ad394844f279f78d4ca1c3e837e86aa03d69c8c5f782b321c8a4b",
    "modified": false,
    "scannedFrom": "aiplatform/KC-Skills-Library-main/.agents/skills/wbs-md/scripts/wbs_rollup.py"
  },
  "provenance": [
    {
      "file": "wbs_rollup.py",
      "path": "KC-Skills-Library-main/.agents/skills/wbs-md/scripts/wbs_rollup.py",
      "commit": null,
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
