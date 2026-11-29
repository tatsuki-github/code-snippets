# AI の作業経過（考え・ツール実行・参照元の一覧）

ID: f3a61fe8-2cd1-495a-9d2a-b0b8f6dbd64e
Revision: 2
Fingerprint: c02aa0214fa34853cac77d654384a295db5011a4f5f646c0351f970488df5b64

## 用途
AI エージェントの手順（考えた内容・ツールの呼び出し・参照元・計画）を状態（実行中・エラー・待機中・完了）付きの行で並べ、詳細を折りたためる。
- AI の作業経過（考え・ツール実行・参照元の一覧）が必要な画面を実装するとき。
- AI エージェントの手順（考えた内容・ツールの呼び出し・参照元・計画）を状態（実行中・エラー・待機中・完了）付きの行で並べ、詳細を折りたためる。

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
- Trace.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル Trace.tsx を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/Trace.tsx",
    "commit": null,
    "sha256": "d94070142c8f44984f6841711471d0b1c09861ef515963a18f8fe6a486ecc4bd",
    "modified": false
  },
  "provenance": [
    {
      "file": "Trace.tsx",
      "path": "scripts/catalog/ui-library/Trace.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: shadcn/ui Trace"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
