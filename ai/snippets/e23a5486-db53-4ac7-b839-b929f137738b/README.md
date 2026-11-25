# 読み込みオーバーレイ

ID: e23a5486-db53-4ac7-b839-b929f137738b
Revision: 1
Fingerprint: a774944d949fd01a1c1761f630c75af834b94b213797fe04126f766c1f04af59

## 用途
領域や画面全体を覆って処理中を示し、操作を止める。表示の遅延と最低表示時間でチラつきを防ぐ。
- 読み込みオーバーレイが必要な画面を実装するとき。
- 領域や画面全体を覆って処理中を示し、操作を止める。表示の遅延と最低表示時間でチラつきを防ぐ。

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
- LoadingOverlay.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル LoadingOverlay.tsx を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/LoadingOverlay.tsx",
    "commit": null,
    "sha256": "d84ea00ef823f50ef7e2a2f476d8b9af111f1477a71d4c42d493a4f45a96c425",
    "modified": false
  },
  "provenance": [
    {
      "file": "LoadingOverlay.tsx",
      "path": "scripts/catalog/ui-library/LoadingOverlay.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Mantine LoadingOverlay, Material UI Backdrop, Ant Design Spin"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
