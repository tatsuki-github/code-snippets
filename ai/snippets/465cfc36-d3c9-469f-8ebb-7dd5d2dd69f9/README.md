# TLS 証明書の有効期限の監視（期限までの日数・警告と危険の段階・複数ホストの一括確認・自動更新の停止の検知）

ID: 465cfc36-d3c9-469f-8ebb-7dd5d2dd69f9
Revision: 2
Fingerprint: c43613eb437047bd0e2edd15fac8af0cfaed3c5a0e92c3352e45e0ad8890f8b3

## 用途
ホストへ TLS で接続して証明書の期限・発行者・SAN を読み、期限までの日数と段階（ok・warning・critical・expired）を返す。期限切れや自己署名でも読める。複数のホストをまとめて調べ、接続できないホストは error に入れて全体は止めない。Let's Encrypt の自動更新が止まっていないかの確認に使う。
- TLS 証明書の有効期限の監視（期限までの日数・警告と危険の段階・複数ホストの一括確認・自動更新の停止の検知）が必要な案件の実装で。
- ホストへ TLS で接続して証明書の期限・発行者・SAN を読み、期限までの日数と段階（ok・warning・critical・expired）を返す。期限切れや自己署名でも読める。複数のホストをまとめて調べ、接続できないホストは error に入れて全体は止めない。Let's Encrypt の自動更新が止まっていないかの確認に使う。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- tls: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- certExpiry.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル certExpiry.ts を同じフォルダへ配置し、import パスを調整する。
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
- Node.js 標準の node:tls が必要（Workers では使えない）。証明書の検証（信頼できる発行元か・ホスト名が合うか）は authorized と authorizationError で返すだけで、接続は止めない。通知（メール・Slack）は呼び出し側で行う。SNI が必要なホストは servername を指定する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（certExpiry.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/certExpiry.ts",
    "commit": null,
    "sha256": "28901fd70da2dde0893df9a2b3cb8f08e1e82a36a7cdfba4c2777f554bb8b773",
    "modified": false
  },
  "provenance": [
    {
      "file": "certExpiry.ts",
      "path": "scripts/catalog/biz-library/certExpiry.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
