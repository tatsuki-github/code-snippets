# グラフのノード検索（名前・別名・表記ゆれ対応）

ID: de6106d9-aa73-4efe-9594-ef98a55aeac4
Revision: 1
Fingerprint: 253071e6f2b7ffa241a086592275cb20f751fe37c6f5045e37bca6ef0cacf924

## 用途
ノードを名前・別名で探して選ぶ検索ボックス。全角半角・大文字小文字・ひらがなカタカナの違いを無視し、一致部分を強調する。
- グラフのノード検索（名前・別名・表記ゆれ対応）が必要な画面を実装するとき。
- ノードを名前・別名で探して選ぶ検索ボックス。全角半角・大文字小文字・ひらがなカタカナの違いを無視し、一致部分を強調する。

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
- GraphSearch.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル GraphSearch.tsx を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/GraphSearch.tsx",
    "commit": null,
    "sha256": "330a28911df745660aea7d64cea524b393e27eb1b1c4272a9917456c5006b6ae",
    "modified": false
  },
  "provenance": [
    {
      "file": "GraphSearch.tsx",
      "path": "scripts/catalog/ui-library/GraphSearch.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Neo4j Bloom の検索, Obsidian のクイックスイッチャー, WAI-ARIA Combobox"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
