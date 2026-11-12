# progress

ID: 03f3b2cc-dba4-4e18-a099-548680531c68
Revision: 1
Fingerprint: 2f30e6532f830ebb076e32b5145f67efdb5a6c28d51f1b49f569afdef5480f82

## 用途
progress.py の再利用可能な処理。
- progress.py の処理を他プロジェクトで再利用するとき。
- progress.py の再利用可能な処理。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- datetime: 対応バージョン未確認 (runtime) 元コードに依存。
- win_mtg.models: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- progress.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル progress.py を配置し、import/パスを調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "knowledge/scripts/win_mtg/progress.py",
    "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
    "sha256": "3f2f4b0db14da334780fb28c93c33541b4d6a90523c7150866711d7e1f29890a",
    "modified": false,
    "scannedFrom": "knowledge/scripts/win_mtg/progress.py"
  },
  "provenance": [
    {
      "file": "progress.py",
      "path": "knowledge/scripts/win_mtg/progress.py",
      "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
