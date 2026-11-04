# 折りたたみJSONビューア

ID: 6d69c9b8-c872-5d52-926b-44cdc32b3db9
Revision: 3
Fingerprint: 7ae7bb606ec38974ffa127ca737c34575cb30be61d3e61e5a99906ae18536dc1

## 用途
JSONのノードを展開して表示する。
- JSON表示・ツリーを実装するとき。
- JSONのノードを展開して表示する。

## 適さない場面
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) 元コードに依存。確認済みの組み合わせは検証記録を参照。
- tailwindcss: 対応バージョン未確認 (style) 元コードのクラスと利用先のバージョン差を確認する。
- Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。

## 配置する実装
- JSONViewer.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル JSONViewer.tsx を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: React・ブラウザ・Tailwind CSSが必要。FloatingSelectMenuはreact-iconsも必要。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 表示・クリック・キーボード操作・狭い画面を確認する。
- アンマウント後にイベント・購読・タイマーが残らないことを確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-studio/frontend/src/components/common/JSONViewer.tsx",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "8af555816b6ed69557fc35f5b99b521db8914d34ae6a9aba4115a1a9ae0c5e6c",
    "modified": false
  },
  "provenance": [
    {
      "file": "JSONViewer.tsx",
      "path": "narekomu-ai-agent-studio/frontend/src/components/common/JSONViewer.tsx",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
