# 角度スライダー（円形）

ID: 215ad487-3f41-46c1-97d4-ed3d11fd0eb3
Revision: 1
Fingerprint: e3e8251b50984765749556751142056e4aeba2cc776aaba24370a2ac36184cc0

## 用途
円の周りのつまみをドラッグ・矢印キーで動かし、刻みや目盛りに合わせて 0〜359° の角度を選ぶスライダー。
- 角度スライダー（円形）が必要な画面を実装するとき。
- 円の周りのつまみをドラッグ・矢印キーで動かし、刻みや目盛りに合わせて 0〜359° の角度を選ぶスライダー。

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
- AngleSlider.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル AngleSlider.tsx を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/AngleSlider.tsx",
    "commit": null,
    "sha256": "ec3ab59e11be4326298208d4c3205041abe4138f80f2ec8a39936ec8969dfc18",
    "modified": false
  },
  "provenance": [
    {
      "file": "AngleSlider.tsx",
      "path": "scripts/catalog/ui-library/AngleSlider.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Mantine AngleSlider"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
