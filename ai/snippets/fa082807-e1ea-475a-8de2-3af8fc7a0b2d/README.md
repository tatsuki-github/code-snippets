# SMPTE ドロップフレームのフレーム番号変換

ID: fa082807-e1ea-475a-8de2-3af8fc7a0b2d
Revision: 2
Fingerprint: bdba157428b81d68a1112c7c78b2325a44672038dff3c6ec2e81d3e9bcfe7f5e

## 用途
放送素材の29.97／59.94 fpsタイムコードを、欠番を考慮して連続フレーム番号に変換します。
- SMPTE ドロップフレームのフレーム番号変換が必要な案件の実装で。
- 放送素材の29.97／59.94 fpsタイムコードを、欠番を考慮して連続フレーム番号に変換します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- smpteDropframe.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル smpteDropframe.ts を同じフォルダへ配置し、import パスを調整する。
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
- セミコロンで表すドロップフレームと24時間内のラベルを扱います。複数日の通算やノンドロップフレームは対象外です。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（smpteDropframe.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/smpteDropframe.ts",
    "commit": null,
    "sha256": "d6b2746313858aee2e730045b8581d6d9dc28fa375767e47e63fb3f8063227a0",
    "modified": false
  },
  "provenance": [
    {
      "file": "smpteDropframe.ts",
      "path": "scripts/catalog/biz-library/smpteDropframe.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
