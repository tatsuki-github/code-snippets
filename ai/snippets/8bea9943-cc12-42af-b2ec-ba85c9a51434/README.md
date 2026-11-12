# notion_rate_limiter

ID: 8bea9943-cc12-42af-b2ec-ba85c9a51434
Revision: 1
Fingerprint: 7a3cb2a2e095b4b34b928a22ad868b77f5bf77e657e97fb37d21682db3d53162

## 用途
Notion API 用トークン単位レートリミッター（integration token 全体で共有）。
- notion_rate_limiter.py の処理を他プロジェクトで再利用するとき。
- Notion API 用トークン単位レートリミッター（integration token 全体で共有）。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- os: 対応バージョン未確認 (runtime) 元コードに依存。
- threading: 対応バージョン未確認 (runtime) 元コードに依存。
- time: 対応バージョン未確認 (runtime) 元コードに依存。
- typing: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- notion_rate_limiter.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル notion_rate_limiter.py を配置し、import/パスを調整する。
3. example.py を参考に呼び出す。

## 使用例
- example.py

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/notion_rate_limiter.py",
    "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
    "sha256": "d2759476b21673e7147419ab8cb2abbfe6dd637b2d4934ae34752ca4c2b32708",
    "modified": false,
    "scannedFrom": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/notion_rate_limiter.py"
  },
  "provenance": [
    {
      "file": "notion_rate_limiter.py",
      "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/notion_rate_limiter.py",
      "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
