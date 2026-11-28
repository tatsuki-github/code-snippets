# ナレッジグラフ表示（力学モデルの自動配置・拡大縮小・全体表示）

ID: 9d9dc2c4-6ed5-463f-abb5-04816c896b08
Revision: 1
Fingerprint: 62edb68024a4fd98b6ed2a6a3e78c1a0ab4afcc35378fecee20e9647da7c7521

## 用途
ノードと関係を力学モデルで自動配置して SVG で描く。種類ごとの色と形、ドラッグ・ホイールでの移動と拡大縮小、全体表示、ホバー・選択時の隣接ノードの強調、経路の強調、関係名の表示、キーボード操作に対応（配置計算は同梱の graphLayout.ts）。
- ナレッジグラフ表示（力学モデルの自動配置・拡大縮小・全体表示）が必要な画面を実装するとき。
- ノードと関係を力学モデルで自動配置して SVG で描く。種類ごとの色と形、ドラッグ・ホイールでの移動と拡大縮小、全体表示、ホバー・選択時の隣接ノードの強調、経路の強調、関係名の表示、キーボード操作に対応（配置計算は同梱の graphLayout.ts）。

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
- KnowledgeGraph.tsx
- graphLayout.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル KnowledgeGraph.tsx、graphLayout.ts を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/KnowledgeGraph.tsx",
    "commit": null,
    "sha256": "918c3842aab6cfbcd9eb187334cc7e43fff358cb9adbc600e7d43f6693831210",
    "modified": false
  },
  "provenance": [
    {
      "file": "KnowledgeGraph.tsx",
      "path": "scripts/catalog/ui-library/KnowledgeGraph.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Neo4j Bloom, Sigma.js, Cytoscape.js, react-force-graph, d3-force"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
