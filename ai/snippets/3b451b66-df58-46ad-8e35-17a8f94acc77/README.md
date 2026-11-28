# useOptimisticList（一覧の楽観的更新と失敗時の巻き戻し）

ID: 3b451b66-df58-46ad-8e35-17a8f94acc77
Revision: 1
Fingerprint: cf16be412cedfbfb8e094e0cf9f21f8b958198be204d0d021678e8c890032133

## 用途
操作を先に画面へ反映し、サーバーの保存が失敗したらその操作だけ元へ戻す一覧のフック。連続した操作は積み重なり、仮の ID を本物に差し替える確定処理、サーバーから取り直した一覧での置き換えにも対応する。
- useOptimisticList（一覧の楽観的更新と失敗時の巻き戻し）が必要な画面を実装するとき。
- 操作を先に画面へ反映し、サーバーの保存が失敗したらその操作だけ元へ戻す一覧のフック。連続した操作は積み重なり、仮の ID を本物に差し替える確定処理、サーバーから取り直した一覧での置き換えにも対応する。

## 適さない場面
- サーバー処理だけで完結させる用途
- 外部 UI ライブラリ（MUI・Vuetify 等）の完全な代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) React 18 以上。確認済みの組み合わせは検証記録を参照。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界（"use client"）内に配置する。

## 配置する実装
- useOptimisticList.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル useOptimisticList.ts を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/useOptimisticList.ts",
    "commit": null,
    "sha256": "0c723a7bc49592adb9d391fc4f6bda7729f4b965b60816ac1c8aecbaa9047da0",
    "modified": false
  },
  "provenance": [
    {
      "file": "useOptimisticList.ts",
      "path": "scripts/catalog/ui-library/useOptimisticList.ts",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: React useOptimistic, TanStack Query optimistic updates"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
