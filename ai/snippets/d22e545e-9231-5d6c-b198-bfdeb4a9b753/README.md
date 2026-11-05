# Markdownフェンスの補完と正規化

ID: d22e545e-9231-5d6c-b198-bfdeb4a9b753
Revision: 3
Fingerprint: d67fecee1a842d0ca238d2b5c45ff3109b45221f02d09c3dbfb859543a1a3381

## 用途
長いバッククォートを含むコードの囲みと未閉鎖フェンスの補完。
- コードフェンス・Markdown補完を実装するとき。
- 長いバッククォートを含むコードの囲みと未閉鎖フェンスの補完。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- markdownFenceSafety.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル markdownFenceSafety.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。
- 元コードのexportと利用側の型・呼び出しを整合させる。

## 制約
- 前提・注意: テキスト処理のみ。HTMLのサニタイズ機能ではない。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.22.1; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/markdownFenceSafety.ts",
    "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
    "sha256": "3a7dc7269a3f6021e62a214303f8682e2a724d721cbfe696989f910c323150e9",
    "modified": false
  },
  "provenance": [
    {
      "file": "markdownFenceSafety.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/markdownFenceSafety.ts",
      "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
