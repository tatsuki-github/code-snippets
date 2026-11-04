# 属性ベースのツールチップ

ID: 306b791e-1284-482e-bff3-05c69a8aaa78
Revision: 3
Fingerprint: 2ec5f82a4ba06fa89049c73087499d89a25a98c154f17193c33667966944a020

## 用途
data-title等の属性からポータルでツールチップを表示。React・ブラウザ環境・Tailwind CSSが必要。アプリのルートに一度だけ配置する。
- ヒント・ツールチップを実装するとき。
- data-title等の属性からポータルでツールチップを表示。React・ブラウザ環境・Tailwind CSSが必要。アプリのルートに一度だけ配置する。

## 適さない場面
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) 元コードに依存。確認済みの組み合わせは検証記録を参照。
- react-dom: 対応バージョン未確認 (runtime) 元コードに依存。確認済みの組み合わせは検証記録を参照。
- tailwindcss: 対応バージョン未確認 (style) 元コードのクラスと利用先のバージョン差を確認する。
- Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。
- アプリルートに一度だけ配置し、対象要素にdata-title属性を指定する。

## 配置する実装
- AppTooltipProvider.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル AppTooltipProvider.tsx を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 個別アプリとの組み合わせは未検証。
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
    "path": "narekomu-ai-agent-studio/frontend/src/components/common/AppTooltipProvider.tsx",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "0557f590fa655ebeb93b0eb408d77308b42710639066709339d26ee95fda8794",
    "modified": false
  },
  "provenance": [
    {
      "file": "AppTooltipProvider.tsx",
      "path": "narekomu-ai-agent-studio/frontend/src/components/common/AppTooltipProvider.tsx",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
