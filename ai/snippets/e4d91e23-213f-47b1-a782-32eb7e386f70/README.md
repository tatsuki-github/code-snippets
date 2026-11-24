# 全銀フォーマット（総合振込・給与振込）のファイル作成と検証

ID: e4d91e23-213f-47b1-a782-32eb7e386f70
Revision: 1
Fingerprint: 11d861e4ab3526e73cb3d17cab28b6bdce29adfd0eb30bf280a26184ae6d30a1

## 用途
全銀協の 120 バイト形式でヘッダー・データ・トレーラー・エンドを作り、件数と合計金額を計算する。受取人名を全銀で使える半角カナに直し（小さいカナ・長音・ひらがな・全角英数）、使えない文字や桁あふれを何件目かを付けてエラーにする。読み取りと件数・合計の突き合わせつき。
- 全銀フォーマット（総合振込・給与振込）のファイル作成と検証が必要な案件の実装で。
- 全銀協の 120 バイト形式でヘッダー・データ・トレーラー・エンドを作り、件数と合計金額を計算する。受取人名を全銀で使える半角カナに直し（小さいカナ・長音・ひらがな・全角英数）、使えない文字や桁あふれを何件目かを付けてエラーにする。読み取りと件数・合計の突き合わせつき。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- zenginTransfer.ts
- fixedWidth.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル zenginTransfer.ts、fixedWidth.ts を同じフォルダへ配置し、import パスを調整する。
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
- 形式は全銀協の標準（総合振込・給与振込）。改行・EOF の有無、依頼人コード・新規コード・EDI 情報の扱いは銀行ごとの仕様に合わせる。「株式会社」などの略語への置き換えは呼び出し側で行う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（zenginTransfer.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/zenginTransfer.ts",
    "commit": null,
    "sha256": "c9cf39ea633fb527d30d16eecf97af0a33c0b065a8d11032996b7666b0862523",
    "modified": false
  },
  "provenance": [
    {
      "file": "zenginTransfer.ts",
      "path": "scripts/catalog/pc-library/zenginTransfer.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "fixedWidth.ts",
      "path": "scripts/catalog/pc-library/fixedWidth.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
