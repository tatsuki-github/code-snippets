# モーダルのEscapeスタック

ID: e6bae444-4972-5a4e-b30d-ac3550fd0c59
Revision: 3
Fingerprint: 41ab58e7bb5fc6130189daf5c5546888629d3803ce2ea467e72bed8a22b721d2

## 用途
最上位のダイアログだけEscapeに反応させる。
- Escape・最上位モーダルを実装するとき。
- 最上位のダイアログだけEscapeに反応させる。

## 適さない場面
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only

- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。

## 配置する実装
- dialogEscapeStack.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル dialogEscapeStack.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。

## 維持すべき動作
- イベント・タイマー・購読・Blob URLを取得した場合は破棄時に解放する。
- 元コードのexportと利用側の型・呼び出しを整合させる。

## 制約
- 前提・注意: ブラウザ専用。破棄時に返された解除関数を呼ぶ。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。
- アンマウント後にイベント・購読・タイマーが残らないことを確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/dialogEscapeStack.ts",
    "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
    "sha256": "086628122b2f1411ddf621c076620d64443cba3effcd454b88d16d47344b2aee",
    "modified": false
  },
  "provenance": [
    {
      "file": "dialogEscapeStack.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/dialogEscapeStack.ts",
      "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
