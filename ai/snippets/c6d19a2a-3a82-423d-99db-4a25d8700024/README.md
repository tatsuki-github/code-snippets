# CLI の部品（色付き出力・日本語の表示幅と表・進捗バー・対話の質問・標準入力・終了コードとエラー処理・シェル補完）

ID: c6d19a2a-3a82-423d-99db-4a25d8700024
Revision: 2
Fingerprint: c2eb26c8a3ffe8c3637689540da1ba205f80bf49debd91d240707e57b890410d

## 用途
コマンドラインツールを作る土台。NO_COLOR / FORCE_COLOR / 非 TTY を尊重した色、全角・絵文字を 2 桁と数える表示幅と表（日本語でも桁がそろう）、TTY では行を書き換え CI のログでは間引いて出す進捗、既定値・検証・やり直し・EOF を扱う対話（ask / confirm / select）、巨大でも一定のメモリで読む標準入力、終了コードの定数と例外を 1 行にする runMain（| head の EPIPE も静かに終了）、bash / zsh / fish の補完スクリプトの生成（シェルへの注入を防ぐ）を備える。
- CLI の部品（色付き出力・日本語の表示幅と表・進捗バー・対話の質問・標準入力・終了コードとエラー処理・シェル補完）が必要な案件の実装で。
- コマンドラインツールを作る土台。NO_COLOR / FORCE_COLOR / 非 TTY を尊重した色、全角・絵文字を 2 桁と数える表示幅と表（日本語でも桁がそろう）、TTY では行を書き換え CI のログでは間引いて出す進捗、既定値・検証・やり直し・EOF を扱う対話（ask / confirm / select）、巨大でも一定のメモリで読む標準入力、終了コードの定数と例外を 1 行にする runMain（| head の EPIPE も静かに終了）、bash / zsh / fish の補完スクリプトの生成（シェルへの注入を防ぐ）を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- readline: 対応バージョン未確認 (builtin) 標準ライブラリ。
- stream: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- cliTerminal.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル cliTerminal.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- 引数の解析は appState の loadLayeredConfig（または既存の引数解析の部品）を使う。パスワードの入力の非表示（raw mode）・矢印キーの選択・スピナーの凝った表示は含まない。補完は名前の候補だけ（引数の値の補完は対象外）。Node.js 20 以上。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（cliTerminal.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/cliTerminal.ts",
    "commit": null,
    "sha256": "4069218c556a0da4861015409516dbb3d5c35e1cb71acfd3e61bcbaebf6c8bab",
    "modified": false
  },
  "provenance": [
    {
      "file": "cliTerminal.ts",
      "path": "scripts/catalog/pc-library/cliTerminal.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
