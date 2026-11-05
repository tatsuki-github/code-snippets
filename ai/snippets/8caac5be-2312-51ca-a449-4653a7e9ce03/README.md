# コードブロックのコピー委譲

ID: 8caac5be-2312-51ca-a449-4653a7e9ce03
Revision: 3
Fingerprint: f58aff273135209d53309884064c33ad5d497d6125ba0e346e59b46aefa613da

## 用途
Prismの行要素を改行結合しクリックを委譲する。
- コードコピー・クリップボードを実装するとき。
- Prismの行要素を改行結合しクリックを委譲する。

## 適さない場面
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only

- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。
- Clipboard APIを許可するHTTPSまたはlocalhost環境。対象DOMに.static-code-blockと.code-copy-btnを付ける。

## 配置する実装
- codeBlockCopy.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル codeBlockCopy.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。

## 維持すべき動作
- イベント・タイマー・購読・Blob URLを取得した場合は破棄時に解放する。
- 元コードのexportと利用側の型・呼び出しを整合させる。

## 制約
- 前提・注意: ブラウザのClipboard APIが必要。指定のCSSセレクタに合うDOMで使用。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。
- アンマウント後にイベント・購読・タイマーが残らないことを確認する。

## 検証記録
状態: current
- typecheck: Node v24.22.1; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-studio/frontend/src/utils/codeBlockCopy.ts",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "256560598e61cbca3d62dd8cb4f944f6524a1e11c7a722e8e9ccbb7c6cde6b06",
    "modified": false
  },
  "provenance": [
    {
      "file": "codeBlockCopy.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/codeBlockCopy.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
