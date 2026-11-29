# useUnsavedChangesWarning（未保存のままページを離れる前の確認）

ID: 38dc2534-e77d-4f5c-a31a-9e77a8c6f167
Revision: 1
Fingerprint: 78788f8e7f25d44d3aff8c13acf3ca4e012a5c692f16347ee1c0ffd42debc4b1

## 用途
未保存の変更があるとき、ページを閉じる・リロードする・別のサイトへ移動する前にブラウザの確認を出すフック。dirty の間だけ beforeunload を登録し、保存後・アンマウントで解除する。アプリ内の画面遷移の前に呼ぶ confirmLeave() も返す。
- useUnsavedChangesWarning（未保存のままページを離れる前の確認）が必要な画面を実装するとき。
- 未保存の変更があるとき、ページを閉じる・リロードする・別のサイトへ移動する前にブラウザの確認を出すフック。dirty の間だけ beforeunload を登録し、保存後・アンマウントで解除する。アプリ内の画面遷移の前に呼ぶ confirmLeave() も返す。

## 適さない場面
- サーバー処理だけで完結させる用途
- 外部 UI ライブラリ（MUI・Vuetify 等）の完全な代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) React 18 以上。確認済みの組み合わせは検証記録を参照。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界（"use client"）内に配置する。

## 配置する実装
- useUnsavedChangesWarning.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル useUnsavedChangesWarning.ts を同じフォルダへ配置し、importパスを調整する。
3. Example.tsxを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.tsx

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 色（blue / slate 等）・角丸・余白を既存のデザイントークンへ置き換える。

## 維持すべき動作
- キーボード操作と ARIA 属性を維持する。
- イベント・タイマー・購読は破棄時に解放する。

## 制約
- 目視・キーボード操作の確認は利用先で行う。
- 日本語UI文言を含む。多言語化は利用先で対応する。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 表示・クリック・キーボード操作・狭い画面（320px）を確認する。
- アンマウント後にイベント・タイマーが残らないことを確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/ui-library/useUnsavedChangesWarning.ts",
    "commit": null,
    "sha256": "c8c7d5a2cf4558b76eb25f31964a0db6d3c1a511e4655ff09be1c82a06e519d4",
    "modified": false
  },
  "provenance": [
    {
      "file": "useUnsavedChangesWarning.ts",
      "path": "scripts/catalog/ui-library/useUnsavedChangesWarning.ts",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: MDN beforeunload event, react-use useBeforeUnload"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
