# JST calendar helpers

ID: e83f85c0-9c58-480e-b815-edf3eacd9a69
Revision: 3
Fingerprint: a2ac73d24629deb24ce316493021c5709d4193f4451a784a4739a6f65f9005b6

## 用途
日時を日本標準時の日付・年月・時刻に変換する関数群。Asia/Tokyoの固定UTC+9を使用。
- 日本時間・日付境界を実装するとき。
- 日時を日本標準時の日付・年月・時刻に変換する関数群。Asia/Tokyoの固定UTC+9を使用。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- jstCalendar.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル jstCalendar.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "provenance": [
    {
      "file": "jstCalendar.ts",
      "path": "narekomu-ai-console/frontend/src/utils/jstCalendar.ts",
      "commit": "c1e216b1696e",
      "note": "説明から復元。未記録の原本ハッシュは推定しない。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
