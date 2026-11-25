# 正規表現の ReDoS の点検（入れ子の繰り返し・重なる選択肢・並んだ繰り返し）と利用者の入力の安全な扱い

ID: 548d139b-c05c-4a0e-9efd-d9f9eac8d530
Revision: 2
Fingerprint: 60673aab6ee0e01dddc6a7f079984043588820fcf46b4497ee41d3eef3fd66a2

## 用途
正規表現を構文解析し、(a+)+ や (a|ab)* のような指数的に遅くなる形と、\d+\d+ のように長い入力で遅くなる形を理由つきで挙げる。利用者が登録するパターンは長さ・記法を絞ってから点検してコンパイルし、検索語は記号をエスケープする。照合する入力の長さも制限できる。
- 正規表現の ReDoS の点検（入れ子の繰り返し・重なる選択肢・並んだ繰り返し）と利用者の入力の安全な扱いが必要な案件の実装で。
- 正規表現を構文解析し、(a+)+ や (a|ab)* のような指数的に遅くなる形と、\d+\d+ のように長い入力で遅くなる形を理由つきで挙げる。利用者が登録するパターンは長さ・記法を絞ってから点検してコンパイルし、検索語は記号をエスケープする。照合する入力の長さも制限できる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- regexSafety.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル regexSafety.ts を同じフォルダへ配置し、import パスを調整する。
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
- 判定は近似で、すべての遅い形を見つけるものではない（通っても入力の長さの上限は必ず設ける）。Node.js の --enable-experimental-regexp-engine や RE2 が使えるなら、利用者のパターンはそちらで実行するのが確実。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（regexSafety.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/regexSafety.ts",
    "commit": null,
    "sha256": "cfd87bb3216c2044f8d05fdb90bcc9edf08ee70d39e4534f58189a82fb1cc58d",
    "modified": false
  },
  "provenance": [
    {
      "file": "regexSafety.ts",
      "path": "scripts/catalog/biz-library/regexSafety.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
