# LAS 1.2 LiDAR 点群の範囲とファイル長の検査

ID: 83522cc5-587b-47d2-9e30-e927f8e38fae
Revision: 2
Fingerprint: d4f63003b22ca1aa0efe302e0a5fcb6e805bf1c02217b044fa292ee6a7a3f366

## 用途
LASのヘッダーだけで点数、XYZ範囲、点レコードに必要なファイル長を照合します。
- LAS 1.2 LiDAR 点群の範囲とファイル長の検査が必要な案件の実装で。
- LASのヘッダーだけで点数、XYZ範囲、点レコードに必要なファイル長を照合します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- las12Header.ts
- protocolBytes.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル las12Header.ts、protocolBytes.ts を同じフォルダへ配置し、import パスを調整する。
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
- 未圧縮LAS 1.2の点形式0〜3を対象にします。実測点とヘッダーの範囲一致は全点の走査で確認してください。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（las12Header.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/las12Header.ts",
    "commit": null,
    "sha256": "452d3fa2e8cbdf5f9fbc1673e6c70498701526145620818c614bc917ada260e7",
    "modified": false
  },
  "provenance": [
    {
      "file": "las12Header.ts",
      "path": "scripts/catalog/biz-library/las12Header.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "protocolBytes.ts",
      "path": "scripts/catalog/biz-library/protocolBytes.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
