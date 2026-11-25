# useThrottle / useThrottledCallback（間引き）

ID: 3f3d2254-fe11-421f-8133-bfec6b99b447
Revision: 1
Fingerprint: 948e065f2eb4d100b11e2ac02c654a89190a0bd7b5fd07dc13394121258bb56d

## 用途
値の更新・関数の呼び出しを一定間隔に 1 回へ間引くフック（先頭と末尾を必ず実行）。
- useThrottle / useThrottledCallback（間引き）が必要な画面を実装するとき。
- 値の更新・関数の呼び出しを一定間隔に 1 回へ間引くフック（先頭と末尾を必ず実行）。

## 適さない場面
- サーバー処理だけで完結させる用途
- 外部 UI ライブラリ（MUI・Vuetify 等）の完全な代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) React 18 以上。確認済みの組み合わせは検証記録を参照。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界（"use client"）内に配置する。

## 配置する実装
- useThrottle.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル useThrottle.ts を同じフォルダへ配置し、importパスを調整する。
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
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/ui-library/useThrottle.ts",
    "commit": null,
    "sha256": "d3938570cdf9f2dfa6bb56d8cd2fd1c211df8a9c5a89f1d0cd59450f19be3964",
    "modified": false
  },
  "provenance": [
    {
      "file": "useThrottle.ts",
      "path": "scripts/catalog/ui-library/useThrottle.ts",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Mantine useThrottledValue・useThrottledCallback, lodash throttle"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
