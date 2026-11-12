# limits

ID: f1da9e73-e6ea-4084-8ac5-fff0ac019f71
Revision: 1
Fingerprint: 7b99c81400bff075d63a3c665ce0f84935b6ebef445add82c31237529a264204

## 用途
インポートするデータ行の上限（ヘッダー除く）
- limits.ts の処理を他プロジェクトで再利用するとき。
- インポートするデータ行の上限（ヘッダー除く）

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- limits.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル limits.ts を配置し、import/パスを調整する。
3. Example.ts を参考に呼び出す。

## 使用例
- Example.ts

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
    "path": "Desktop/private/owntra/src/lib/csv/limits.ts",
    "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
    "sha256": "5b996913d53aec6bd83e25a2db7bae782ba470f2a87f312972fa0f5f5f33b29c",
    "modified": false,
    "scannedFrom": "Desktop/private/owntra/src/lib/csv/limits.ts"
  },
  "provenance": [
    {
      "file": "limits.ts",
      "path": "Desktop/private/owntra/src/lib/csv/limits.ts",
      "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
