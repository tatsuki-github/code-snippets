# 期限つきの署名 URL（パス・メソッド・クエリ・利用者への束縛・鍵の入れ替え）

ID: 6a57d785-1eaa-4bd2-ac56-70f6304fca37
Revision: 2
Fingerprint: 770d180c89d4f128dded14430a0b00bf8cf1c1ba25c4aeea56c564a8a70d49ee

## 用途
ダウンロード・画像の配信・メールのリンクに、パス・メソッド・期限・クエリと任意の束縛（利用者 ID など）を HMAC-SHA256 で署名した URL を発行し、配信側で検証する。束縛した値は URL に載せず、クエリの順番の違いは許すが、追加・書き換えは通さない。鍵 ID つきで鍵を入れ替えられる。
- 期限つきの署名 URL（パス・メソッド・クエリ・利用者への束縛・鍵の入れ替え）が必要な案件の実装で。
- ダウンロード・画像の配信・メールのリンクに、パス・メソッド・期限・クエリと任意の束縛（利用者 ID など）を HMAC-SHA256 で署名した URL を発行し、配信側で検証する。束縛した値は URL に載せず、クエリの順番の違いは許すが、追加・書き換えは通さない。鍵 ID つきで鍵を入れ替えられる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- signedUrl.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル signedUrl.ts を同じフォルダへ配置し、import パスを調整する。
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
- URL はログ・リファラー・ブラウザの履歴に残るので、期限は短くし、配信時は Cache-Control: private, no-store と Referrer-Policy をつける。S3 / GCS / Azure の署名 URL が使えるならそちらを優先する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（signedUrl.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/signedUrl.ts",
    "commit": null,
    "sha256": "099328689f37a9b85ca1c17c026b17c1842daa3e441ab01bdbb2586e5d26cbed",
    "modified": false
  },
  "provenance": [
    {
      "file": "signedUrl.ts",
      "path": "scripts/catalog/biz-library/signedUrl.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
