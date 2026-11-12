# useNeedsVerticalScroll

ID: 3ca77e2a-a439-45f9-9d10-ce9441d8af7c
Revision: 3
Fingerprint: 09b89b6f150260fdcbf5c29f2dc479a30abf5c8416812b5b7f96361eb1b065a1

## 用途
要素に縦スクロールが必要かを測定するHook。Reactとブラウザ環境が必要。ResizeObserverがない場合は初回計測のみ。内容変更時はobserveKeyを更新する。 importパスは同じフォルダ配置用に変更。
- はみ出し・スクロール要否を実装するとき。
- 要素に縦スクロールが必要かを測定するHook。Reactとブラウザ環境が必要。ResizeObserverがない場合は初回計測のみ。内容変更時はobserveKeyを更新する。 importパスは同じフォルダ配置用に変更。

## 適さない場面
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) 元コードに依存。確認済みの組み合わせは検証記録を参照。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。

## 配置する実装
- useNeedsVerticalScroll.ts
- elementNeedsVerticalScroll.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル useNeedsVerticalScroll.ts / elementNeedsVerticalScroll.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsxを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.tsx

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。

## 維持すべき動作
- イベント・タイマー・購読・Blob URLを取得した場合は破棄時に解放する。
- 元コードのexportと利用側の型・呼び出しを整合させる。
- elementNeedsVerticalScroll.tsも同じフォルダへ配置する。内容の構造変化時はobserveKeyを更新する。

## 制約
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。
- アンマウント後にイベント・購読・タイマーが残らないことを確認する。

## 検証記録
状態: current
- integration: React 19.3.1, Vite 7.3.7, Tailwind 3.4.19, Next.js 16.3.8; fresh consumer build (not a browser interaction test); npm run check:integration
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "provenance": [
    {
      "file": "useNeedsVerticalScroll.ts",
      "path": "narekomu-ai-chatbot/frontend/src/hooks/useNeedsVerticalScroll.ts",
      "commit": "646e4b861f4e",
      "note": "説明から復元。未記録の原本ハッシュは推定しない。"
    },
    {
      "file": "elementNeedsVerticalScroll.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/elementNeedsVerticalScroll.ts",
      "commit": "646e4b861f4e",
      "note": "説明から復元。未記録の原本ハッシュは推定しない。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
