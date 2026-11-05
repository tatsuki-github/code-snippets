# ローカル日時のパースと整形

ID: 4121f96a-982e-4c9d-89b8-f70950fa9fea
Revision: 3
Fingerprint: af8d064c40068921352f93fef3c71c7818f773b4bfef5571bdd4cd9b93d7a3bf

## 用途
実在する日時かを検証しローカル日時の各項目を返す。タイムゾーン付きISO文字列のパーサーではない。
- 日時入力・存在しない日付を実装するとき。
- 実在する日時かを検証しローカル日時の各項目を返す。タイムゾーン付きISO文字列のパーサーではない。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- localDateTime.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル localDateTime.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 個別アプリとの組み合わせは未検証。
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
    "path": "narekomu-ai-console/frontend/src/utils/logTimeRange.ts",
    "commit": "c1e216b1696edbfeabe67dc5c2c68dd521797c59",
    "sha256": "56dea89e4b5ae21f831fc40926ca16bd04a750d97c41cc82525769f10206c823",
    "modified": false
  },
  "provenance": [
    {
      "file": "localDateTime.ts",
      "path": "narekomu-ai-console/frontend/src/utils/logTimeRange.ts",
      "commit": "c1e216b1696edbfeabe67dc5c2c68dd521797c59",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
