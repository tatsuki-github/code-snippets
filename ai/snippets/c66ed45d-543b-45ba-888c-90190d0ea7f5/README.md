# HL7 v2.5.1 元メッセージ制御ID付きACK生成

ID: c66ed45d-543b-45ba-888c-90190d0ea7f5
Revision: 2
Fingerprint: b3ecbbc3c34baf1ac82115a68b172f72c0c092e20496c7973727e456047ad115

## 用途
受信済みのHL7 v2メッセージからMSHを読み、送受信先を反転したアプリケーションACKを組み立てます。
- HL7 v2.5.1 元メッセージ制御ID付きACK生成が必要な案件の実装で。
- 受信済みのHL7 v2メッセージからMSHを読み、送受信先を反転したアプリケーションACKを組み立てます。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- hl7v2OriginalAck.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル hl7v2OriginalAck.ts を同じフォルダへ配置し、import パスを調整する。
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
- HL7 v2.5.1のoriginal acknowledgment modeを対象にします。受け付け結果の判断とMLLPフレーミングは呼び出し側で行います。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（hl7v2OriginalAck.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/hl7v2OriginalAck.ts",
    "commit": null,
    "sha256": "44cb8fc68feb6c69fecd400f6eca85e676fbc75f8d6b2db8532b649ff3b16104",
    "modified": false
  },
  "provenance": [
    {
      "file": "hl7v2OriginalAck.ts",
      "path": "scripts/catalog/biz-library/hl7v2OriginalAck.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
