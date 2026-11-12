# useToggle（真偽値の切り替え）

ID: 77a32285-221b-4e8f-9c2e-819129a56d6f
Revision: 1
Fingerprint: 7a8a5719659f870f0644cf7cde721c7829bae1d24b834395a6211e1e0fb1d889

## 用途
開閉状態をまとめて扱うフック。
- useToggle（真偽値の切り替え）が必要な画面を実装するとき。
- 開閉状態をまとめて扱うフック。

## 適さない場面
- サーバー処理だけで完結させる用途
- 外部 UI ライブラリ（MUI・Vuetify 等）の完全な代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) React 18 以上。確認済みの組み合わせは検証記録を参照。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界（"use client"）内に配置する。

## 配置する実装
- useToggle.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル useToggle.ts を同じフォルダへ配置し、importパスを調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/ui-library/useToggle.ts",
    "commit": null,
    "sha256": "9c3662e658ab734f65d62b12f5aaff66a2cd4fd61de3950d5bb1f45d985240fd",
    "modified": false
  },
  "provenance": [
    {
      "file": "useToggle.ts",
      "path": "scripts/catalog/ui-library/useToggle.ts",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Material UI / Vuetify の開閉状態管理"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
