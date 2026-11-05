# プロンプトテンプレート変数の抽出と置換

ID: 3335f32a-1698-4ae2-8663-7bffd382adae
Revision: 2
Fingerprint: 1e2d3202b8324b9e876e85463087340a069cc4eea0e98f61462b87c806a90bc7

## 用途
{{変数}} の抽出・定義マージ・置換・プレビュー分割・バリデーションを純関数で行う。
- プロンプト変数・テンプレート置換を実装するとき。
- {{変数}} の抽出・定義マージ・置換・プレビュー分割・バリデーションを純関数で行う。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- promptTemplateRender.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル promptTemplateRender.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: 識別子は英数・_・日本語。アプリ固有の保存APIやUIは含まない。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/promptTemplateRender.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "e9edeb2352ecb00a8ef2a566eeaed1cd721db1506b80485f188b18b88bb07383",
    "modified": false
  },
  "provenance": [
    {
      "file": "promptTemplateRender.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/promptTemplateRender.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
