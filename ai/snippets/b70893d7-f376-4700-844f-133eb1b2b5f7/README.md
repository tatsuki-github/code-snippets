# AI チャットの Route Handler（Vercel AI SDK 7：streamText・UIMessage の zod 検証・会話の長さ制限・req.signal での中断・エラー文の整形・保存の差し込み口）

ID: b70893d7-f376-4700-844f-133eb1b2b5f7
Revision: 1
Fingerprint: b4fac2671af2688ee91f5c0d1789ebef8743ee346510a27e628b54a2d9b0007b

## 用途
useChat から届く UIMessage[] を zod で検証し、件数・文字数・本文サイズの上限を超えたら 400 / 413 を返す。instructions（system プロンプト）付きで streamText を呼び、req.signal とタイムアウトで中断し、toUIMessageStream + createUIMessageStreamResponse でストリームを返す。ストリーム中のエラーは利用者向けの日本語に整形し、onSave で停止・切断時も含めて会話を保存できる。
- AI チャット（Vercel AI SDK）を新しい案件に組み込むときの土台として。
- useChat から届く UIMessage[] を zod で検証し、件数・文字数・本文サイズの上限を超えたら 400 / 413 を返す。instructions（system プロンプト）付きで streamText を呼び、req.signal とタイムアウトで中断し、toUIMessageStream + createUIMessageStreamResponse でストリームを返す。ストリーム中のエラーは利用者向けの日本語に整形し、onSave で停止・切断時も含めて会話を保存できる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- ai: ^7.0.184 (runtime) Vercel AI SDK 本体（streamText・toUIMessageStream・createUIMessageStreamResponse など）。
- zod: ^4.6.0 (runtime) 要求本文の検証。
- Node.js 20 以上（ESM・TypeScript strict）。npm install ai zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- chatRoute.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. chatRoute.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（chatRoute.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- AI SDK 7 では system → instructions、onFinish → onEnd、stepCountIs → isStepCount に改名され、result.toUIMessageStreamResponse() は非推奨（toUIMessageStream + createUIMessageStreamResponse を使う）。maxDuration は app/api/chat/route.ts で直接 export する。Vercel で停止をサーバーまで届けるには vercel.json の supportsCancellation が必要。authorize を省くと全員を通すので、公開デモ以外では必ずセッションで認可する。利用者のメッセージはテキストだけを受ける（ファイルを受けるなら検証を足す）。
- 同梱テスト（chatRoute.snippet-test.ts）で MockLanguageModelV4 を使い、SSE の中身（start・text-delta・finish）、instructions が system として渡ること、onSave の内容と使用量、履歴の切り詰め、件数・文字数・本文サイズの上限（境界を含む）での 400 / 413、system ロール・空・不正 JSON の拒否、401・500、ツール（toolsContext・activeTools・結果のストリーム）、req.signal の中断がモデルまで届き isAborted で保存されること、429 の利用者向け文言と詳細の非表示を確認。実際のモデル・Next.js 上での動作は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（chatRoute.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/ai-chat/chatRoute.ts",
    "commit": null,
    "sha256": "bde8e22eea33f7ae8cb905366cb52ba6cbad2945d2fdb7863fc3fcb9d4165e12",
    "modified": false
  },
  "provenance": [
    {
      "file": "chatRoute.ts",
      "path": "scripts/catalog/stack-library/ai-chat/chatRoute.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
