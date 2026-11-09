# 型付きデータテーブル

ID: c849c123-70d1-5cba-8d0e-d0c867a4d147
Revision: 3
Fingerprint: ab031791a00b882f9f3aa198074fd9c3a75201a35194c546a8f5718fab00562c

## 用途
共通UIとして切り出した型付きデータテーブル。
- 表・一覧表示を実装するとき。
- 共通UIとして切り出した型付きデータテーブル。

## 適さない場面
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) 元コードに依存。確認済みの組み合わせは検証記録を参照。
- tailwindcss: 対応バージョン未確認 (style) 元コードのクラスと利用先のバージョン差を確認する。
- Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。

## 配置する実装
- Table.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル Table.tsx を同じフォルダへ配置し、利用先のimportパスを調整する。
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
    "path": "narekomu-ai-admin/frontend/src/components/ui/Table.tsx",
    "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
    "sha256": "6b7269efd3a95a5e14a2c81fb15b69aa003eec0aa925564666bfc8b48479bf92",
    "modified": false
  },
  "provenance": [
    {
      "file": "Table.tsx",
      "path": "narekomu-ai-admin/frontend/src/components/ui/Table.tsx",
      "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
