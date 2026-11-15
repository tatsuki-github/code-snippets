# WebSocket サーバー（RFC 6455・ハンドシェイク・Origin の許可リスト・上限・ping/pong とハートビート・プロトコル違反の検出）

ID: 3941f645-7046-4387-a49f-a265f6ce00aa
Revision: 1
Fingerprint: 9901f4c8aa0c35c4c58ea8af6e6ddbeca1558dc2ff9d71fd24ec01ad745828f4

## 用途
依存なしの WebSocket サーバー。node:http の upgrade に接続して使う。ハンドシェイク（Sec-WebSocket-Accept・版の確認 426・Origin の許可リスト・経路・認可フック・同時接続の上限・サブプロトコル）、フレームの解析（マスク・分割・ping/pong・close・1 バイトずつ届いても処理）、メッセージの大きさの上限（本文を受け取る前に判定）、プロトコル違反（マスクなし・RSV・不正な opcode・不正な UTF-8・不正な close コード）を適切なコードで閉じる、ハートビート（pong が返らない接続を閉じる）、broadcast を備える。
- WebSocket サーバー（RFC 6455・ハンドシェイク・Origin の許可リスト・上限・ping/pong とハートビート・プロトコル違反の検出）が必要な案件の実装で。
- 依存なしの WebSocket サーバー。node:http の upgrade に接続して使う。ハンドシェイク（Sec-WebSocket-Accept・版の確認 426・Origin の許可リスト・経路・認可フック・同時接続の上限・サブプロトコル）、フレームの解析（マスク・分割・ping/pong・close・1 バイトずつ届いても処理）、メッセージの大きさの上限（本文を受け取る前に判定）、プロトコル違反（マスクなし・RSV・不正な opcode・不正な UTF-8・不正な close コード）を適切なコードで閉じる、ハートビート（pong が返らない接続を閉じる）、broadcast を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- http: 対応バージョン未確認 (builtin) 標準ライブラリ。
- stream: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- wsServer.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル wsServer.ts を同じフォルダへ配置し、import パスを調整する。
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
- 圧縮（permessage-deflate）・拡張・複数台のサーバー間の broadcast（Redis 等）は含まない。ブラウザから使うときは必ず allowedOrigins を指定し、認証は接続時（verifyClient）に行う（接続後のメッセージで認証すると、未認証のまま接続を保持される）。接続ごとの送信の背圧（バッファがたまる）は処理していないので、大量の送信では bufferedAmount 相当の監視が必要。Node.js 20 以上。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（wsServer.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/wsServer.ts",
    "commit": null,
    "sha256": "8e11041ffdfa9fda0e78bb74ce9e72b11c43b0c46c058e890a1acf8a8f713d9e",
    "modified": false
  },
  "provenance": [
    {
      "file": "wsServer.ts",
      "path": "scripts/catalog/pc-library/wsServer.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
