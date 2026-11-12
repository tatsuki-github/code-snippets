# useModalFocus

ID: 85ef3952-5e03-4b63-9168-0be9c4dfa7a2
Revision: 2
Fingerprint: f028984c0d23356814b7413e5c38c2f86e39301f2b1b101f6f1fa865b89dcce6

## 用途
Keep keyboard focus inside an open modal and restore its opener on close.
- useModalFocus の処理を他プロジェクトで再利用するとき。
- Keep keyboard focus inside an open modal and restore its opener on close.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: >=18.0.0 (runtime) 導入条件に記載された下限。動作の確認範囲は検証記録を参照。
- React 18以上が必要。

## 配置する実装
- useModalFocus.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 同梱ファイル(useModalFocus.ts)を同じディレクトリに配置する。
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
- 対象アプリの型チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/ekiden-gap/src/hooks/useModalFocus.ts",
    "commit": "93295cafcf87300cf53d15bb087bcf67c3344563",
    "sha256": "ad0f7b3553c752ce798b119a4238a34ffcef022ef55ea9ab51a9ec48bfeb7a35",
    "modified": true,
    "scannedFrom": "Desktop/private/ekiden-gap/src/hooks/useModalFocus.ts"
  },
  "provenance": [
    {
      "file": "useModalFocus.ts",
      "path": "Desktop/private/ekiden-gap/src/hooks/useModalFocus.ts",
      "commit": "93295cafcf87300cf53d15bb087bcf67c3344563",
      "note": "スキャン抽出（相対import書き換えあり）。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
