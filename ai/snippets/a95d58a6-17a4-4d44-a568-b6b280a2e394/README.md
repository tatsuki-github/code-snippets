# AI チャットのツール呼び出しと構造化出力（Vercel AI SDK 7：tool の inputSchema・toolsContext での権限チェック・activeTools・isStepCount の上限・Output.object）

ID: a95d58a6-17a4-4d44-a568-b6b280a2e394
Revision: 1
Fingerprint: 94dc983d1f960781d9c07b8d06e1b7f09ebcecb82f0bffa8c3cf27bac55bb53a

## 用途
zod の入力スキーマと contextSchema を持つツール（ナレッジ検索・チケット起票）を定義し、呼び出し元（利用者・テナント・ロール）を toolsContext で渡して execute で権限を確かめる。権限のないツールは activeTools でモデルに見せず、stopWhen: isStepCount でツールの往復に上限を付ける。Output.object で問い合わせを分類し、検証済みの JSON を返す関数も含む。
- AI チャット（Vercel AI SDK）を新しい案件に組み込むときの土台として。
- zod の入力スキーマと contextSchema を持つツール（ナレッジ検索・チケット起票）を定義し、呼び出し元（利用者・テナント・ロール）を toolsContext で渡して execute で権限を確かめる。権限のないツールは activeTools でモデルに見せず、stopWhen: isStepCount でツールの往復に上限を付ける。Output.object で問い合わせを分類し、検証済みの JSON を返す関数も含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- ai: ^7.0.184 (runtime) Vercel AI SDK 本体（tool・generateText・Output・isStepCount）。
- zod: ^4.6.0 (runtime) ツールの入力・context・出力のスキーマ。
- Node.js 20 以上（ESM・TypeScript strict）。npm install ai zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- chatTools.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. chatTools.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（chatTools.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- AI SDK 7 で experimental_context はツールごとの context（contextSchema + toolsContext）に、experimental_output は output に、stepCountIs は isStepCount に変わった。toolCalls / toolResults は全ステップ分になる（最終ステップだけなら finalStep）。tenantId などはツールの入力に持たせず context から取る。ツールの結果はそのままモデルへ入るため、個人情報や秘密は返さない。書き込み系は toolApproval による承認も検討する。
- 同梱テスト（chatTools.snippet-test.ts）で MockLanguageModelV4 を使い、ツールの実行とテナントが context から渡ること・結果の抜粋の長さ、activeTools で権限のないツールが送られないこと、execute 自体の権限拒否、起票の作成者、isStepCount での打ち切り、不正なロールの拒否、Output.object の型付きの結果・responseFormat・スキーマ違反の StructuredOutputError・空入力の拒否と長文の切り詰めを確認。実際のモデルでのツール選択の精度は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（chatTools.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/ai-chat/chatTools.ts",
    "commit": null,
    "sha256": "90e887b784a8042cf702322dfa32d17b15f84ee0e6eec11eb508e557c53150cd",
    "modified": false
  },
  "provenance": [
    {
      "file": "chatTools.ts",
      "path": "scripts/catalog/stack-library/ai-chat/chatTools.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
