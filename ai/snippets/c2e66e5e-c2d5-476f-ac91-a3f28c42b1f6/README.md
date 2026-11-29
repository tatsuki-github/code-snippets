# リキッドグラス（背景が屈折するガラス面）

ID: c2e66e5e-c2d5-476f-ac91-a3f28c42b1f6
Revision: 1
Fingerprint: 25efff2b55ceff3228edf8c7b61aee72c8d3689ae776a720d1df24132d4d20f5

## 用途
backdrop-filter と SVG 変位フィルターで背景を屈折させるガラス面。非対応環境はぼかしか半透明で代替する。
- リキッドグラス（背景が屈折するガラス面）が必要な画面を実装するとき。
- backdrop-filter と SVG 変位フィルターで背景を屈折させるガラス面。非対応環境はぼかしか半透明で代替する。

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
- LiquidGlass.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル LiquidGlass.tsx を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/LiquidGlass.tsx",
    "commit": null,
    "sha256": "ba2539e3eb7d5419f8eff355cb0b915aad0eb45430a753176c86274f328e7e45",
    "modified": false
  },
  "provenance": [
    {
      "file": "LiquidGlass.tsx",
      "path": "scripts/catalog/ui-library/LiquidGlass.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Aceternity UI Liquid Glass"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
