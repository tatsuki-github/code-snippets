# 手書き風の強調（蛍光ペン・下線・丸囲み・ポインタ・マーカー・波線）

ID: ad35fe46-9bbe-4229-b301-4a4a013b6ce4
Revision: 1
Fingerprint: 1961a4a693129db75d2bdcaa1877a6a16630a60d470108677ec0affa1734c3c3

## 用途
文章中の語を手書き風の蛍光ペン・下線・丸囲み・枠・取り消し線で描いて強調する。枠とポインタ、背景ドットとマーカー、流れる波線の下線も含む。
- 手書き風の強調（蛍光ペン・下線・丸囲み・ポインタ・マーカー・波線）が必要な画面を実装するとき。
- 文章中の語を手書き風の蛍光ペン・下線・丸囲み・枠・取り消し線で描いて強調する。枠とポインタ、背景ドットとマーカー、流れる波線の下線も含む。

## 適さない場面
- サーバー処理だけで完結させる用途
- 外部 UI ライブラリ（MUI・Vuetify 等）の完全な代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) React 18 以上。確認済みの組み合わせは検証記録を参照。
- tailwindcss: 対応バージョン未確認 (style) 標準ユーティリティのみ使用。テーマ拡張は不要。
- Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界（"use client"）内に配置する。

## 配置する実装
- Highlighter.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル Highlighter.tsx を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/Highlighter.tsx",
    "commit": null,
    "sha256": "8bd599bfdac0797cd665009935dd62c757e6043baf58c729a64a01589a770b99",
    "modified": false
  },
  "provenance": [
    {
      "file": "Highlighter.tsx",
      "path": "scripts/catalog/ui-library/Highlighter.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Magic UI Highlighter, Aceternity Pointer Highlight, Aceternity Hero Highlight, Aceternity Squiggly Text"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
