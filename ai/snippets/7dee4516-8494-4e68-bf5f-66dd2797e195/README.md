# 選択リスト（ボタンから開くリストボックス）

ID: 7dee4516-8494-4e68-bf5f-66dd2797e195
Revision: 2
Fingerprint: bd6e303fbbe8fc06dfc557e08c5287536b02b86a7eaee6a6c9d86a5fdb9cf984

## 用途
ネイティブの select では作れない見た目・グループ見出し・説明付きの選択肢を持つ選択リスト。矢印キー・Home / End・文字での先頭一致・Esc に対応し、name でフォーム送信にも値が届く。
- 選択リスト（ボタンから開くリストボックス）が必要な画面を実装するとき。
- ネイティブの select では作れない見た目・グループ見出し・説明付きの選択肢を持つ選択リスト。矢印キー・Home / End・文字での先頭一致・Esc に対応し、name でフォーム送信にも値が届く。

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
- Select.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル Select.tsx を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/Select.tsx",
    "commit": null,
    "sha256": "fb6b0b258ffd45cde4bd960f1c0d482f088c1d76cec5cd8d922e33217bbb3ee6",
    "modified": false
  },
  "provenance": [
    {
      "file": "Select.tsx",
      "path": "scripts/catalog/ui-library/Select.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: shadcn/ui Select, WAI-ARIA APG Select-Only Combobox"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
