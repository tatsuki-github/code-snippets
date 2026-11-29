# DNS SOA シリアルの周回と順序未定義の比較

ID: 4d5e2d6a-76d9-4810-a00c-a009a53b5c06
Revision: 2
Fingerprint: 5d6b3e0302a0656ae1d944584fdabde4fbc67861bc9ea33603606d7907a02dc6

## 用途
ゾーン転送のSOAシリアルを、32ビットの周回を考慮して比較します。
- DNS SOA シリアルの周回と順序未定義の比較が必要な案件の実装で。
- ゾーン転送のSOAシリアルを、32ビットの周回を考慮して比較します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- dnsSerialArithmetic.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル dnsSerialArithmetic.ts を同じフォルダへ配置し、import パスを調整する。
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
- RFC 1982の32ビット比較に限定します。差が2³¹の場合は順序未定義として人手確認に回します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（dnsSerialArithmetic.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/dnsSerialArithmetic.ts",
    "commit": null,
    "sha256": "24e454aca9f9f834aa0242cd54290a3c9ee2d982d136e82b6a37f6c28ce450cc",
    "modified": false
  },
  "provenance": [
    {
      "file": "dnsSerialArithmetic.ts",
      "path": "scripts/catalog/biz-library/dnsSerialArithmetic.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
