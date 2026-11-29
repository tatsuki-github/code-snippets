# 波・渦の背景（canvas）

ID: fa93dab3-0c95-4850-b0c8-0f51f06c21e7
Revision: 1
Fingerprint: 9469dec36979bc05fbccfde97df41cb5d1d3fcf394acaac8493f80756a803134

## 用途
自前ノイズでゆらゆら重なる色の波と、中心のまわりを渦巻いて流れる粒子を canvas に描く背景。
- 波・渦の背景（canvas）が必要な画面を実装するとき。
- 自前ノイズでゆらゆら重なる色の波と、中心のまわりを渦巻いて流れる粒子を canvas に描く背景。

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
- WavyBackground.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル WavyBackground.tsx を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/WavyBackground.tsx",
    "commit": null,
    "sha256": "03f89d09dd2c7e6cc846da6e1bcd2c53adbff33a700b06a0bd3a172b81971468",
    "modified": false
  },
  "provenance": [
    {
      "file": "WavyBackground.tsx",
      "path": "scripts/catalog/ui-library/WavyBackground.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Aceternity Wavy Background, Aceternity Vortex Background"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
