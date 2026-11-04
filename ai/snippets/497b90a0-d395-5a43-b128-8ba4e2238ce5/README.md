# ラベル・エラー付き入力

ID: 497b90a0-d395-5a43-b128-8ba4e2238ce5
Revision: 3
Fingerprint: 1700ce2060c532d466450403fd853d1a284b8264a771002631fcee31b57055f9

## 用途
共通UIとして切り出したラベル・エラー付き入力。
- 入力欄・フォームを実装するとき。
- 共通UIとして切り出したラベル・エラー付き入力。

## 適さない場面
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) 元コードに依存。確認済みの組み合わせは検証記録を参照。
- tailwindcss: 対応バージョン未確認 (style) 元コードのクラスと利用先のバージョン差を確認する。
- Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。

## 配置する実装
- Input.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル Input.tsx を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsxを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.tsx

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 色・余白・ラベルを既存のデザインに合わせる。

## 維持すべき動作
- イベント・タイマー・購読・Blob URLを取得した場合は破棄時に解放する。
- 元コードのexportと利用側の型・呼び出しを整合させる。

## 制約
- 前提・注意: React 18以上・Tailwind CSSが必要。利用先のTailwindのcontentまたはsourceにコピー先ファイルを含める。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 表示・クリック・キーボード操作・狭い画面を確認する。
- アンマウント後にイベント・購読・タイマーが残らないことを確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- integration: React 19.3.1, Vite 7.3.7, Tailwind 3.4.19, Next.js 16.3.8; fresh consumer build (not a browser interaction test); npm run check:integration

## 出典
{
  "source": {
    "path": "narekomu-ai-admin/frontend/src/components/ui/Input.tsx",
    "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
    "sha256": "273de048fd41859fa4dba889cff1282d7a8c5fc4f73571630b44e86858ace636",
    "modified": false
  },
  "provenance": [
    {
      "file": "Input.tsx",
      "path": "narekomu-ai-admin/frontend/src/components/ui/Input.tsx",
      "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
