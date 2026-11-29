# レート制限の判定（トークンバケット・スライディングウィンドウ・状態を渡して返す純粋関数・RateLimit と Retry-After ヘッダー）

ID: b0cec236-7750-45a4-83f7-e0f8aeb0bb8a
Revision: 1
Fingerprint: 34dd3cb481066c7d98ea9cbfdca6d73eb64e497d1ed9c1d49203b2c6314d372b

## 用途
API の呼び出し回数制限の判定を、保存先に依存しない純粋関数で提供する。トークンバケット（バースト許容と毎秒の補充・コスト指定）と、直前の窓の件数を重なり分だけ足すスライディングウィンドウ（窓の境目で倍通さない）を、現在の状態と時刻から「許可か・次の状態・待ち時間・残り」で返す。RateLimit-* と Retry-After のヘッダー値も作る。
- レート制限の判定（トークンバケット・スライディングウィンドウ・状態を渡して返す純粋関数・RateLimit と Retry-After ヘッダー）が必要な案件の実装で。
- API の呼び出し回数制限の判定を、保存先に依存しない純粋関数で提供する。トークンバケット（バースト許容と毎秒の補充・コスト指定）と、直前の窓の件数を重なり分だけ足すスライディングウィンドウ（窓の境目で倍通さない）を、現在の状態と時刻から「許可か・次の状態・待ち時間・残り」で返す。RateLimit-* と Retry-After のヘッダー値も作る。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- rateLimitWindow.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル rateLimitWindow.ts を同じフォルダへ配置し、import パスを調整する。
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
- 状態の保存と、複数サーバー間での原子的な更新（Redis の Lua スクリプト・トランザクション）は利用先で行う。キー（ユーザー・IP）の決め方、プロキシ越しの IP の取り方は含まない。スライディングウィンドウは近似で、厳密なログ方式ではない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（rateLimitWindow.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/rateLimitWindow.ts",
    "commit": null,
    "sha256": "b907b71c821672ec922731ef021a492efa1477f5fbffe6e2e352d0d241461d97",
    "modified": false
  },
  "provenance": [
    {
      "file": "rateLimitWindow.ts",
      "path": "scripts/catalog/biz-library/rateLimitWindow.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
