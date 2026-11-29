# 段階表示の読み込み（手順が順に完了していく）

ID: 234d1e3f-4f97-4dc0-81cf-5915dba8d29f
Revision: 1
Fingerprint: a585a67206d76972dfa9fd4a0889f8cd5595175d75956b36abe24bf47dac80a4

## 用途
「準備中→確認中→完了」のように手順の一覧が順にチェックされていく全画面の待ち表示。
- 段階表示の読み込み（手順が順に完了していく）が必要な画面を実装するとき。
- 「準備中→確認中→完了」のように手順の一覧が順にチェックされていく全画面の待ち表示。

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
- MultiStepLoader.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル MultiStepLoader.tsx を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/MultiStepLoader.tsx",
    "commit": null,
    "sha256": "61c998e30eac3a20e5f0be76c863da267de3bd6a0e6478335e0d9e1dbf92f935",
    "modified": false
  },
  "provenance": [
    {
      "file": "MultiStepLoader.tsx",
      "path": "scripts/catalog/ui-library/MultiStepLoader.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Aceternity UI Multi Step Loader"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
