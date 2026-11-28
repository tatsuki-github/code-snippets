# AI チャットの画面（@ai-sdk/react の useChat + DefaultChatTransport：送信・停止・再生成・エラー表示・ストリーミング中の状態・Tailwind）

ID: 8dbd2ed3-1675-45f5-9b76-890281eee687
Revision: 2
Fingerprint: 8075a195bd218d48798aaab683036172e2913025434a228893924dc28c7aeb90

## 用途
useChat と DefaultChatTransport で /api/chat とつなぐクライアント コンポーネント。Enter 送信（IME 変換中は送らない）、応答中の停止、再生成、サーバーの JSON エラーやストリーム中のエラーの表示と再試行、status による「考え中」表示・ボタンの切り替え、文字数の表示と上限を Tailwind で備える。
- AI チャット（Vercel AI SDK）を新しい案件に組み込むときの土台として。
- useChat と DefaultChatTransport で /api/chat とつなぐクライアント コンポーネント。Enter 送信（IME 変換中は送らない）、応答中の停止、再生成、サーバーの JSON エラーやストリーム中のエラーの表示と再試行、status による「考え中」表示・ボタンの切り替え、文字数の表示と上限を Tailwind で備える。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: browser; SSR: client-only
- @ai-sdk/react: ^4.0.189 (runtime) useChat フック。
- ai: ^7.0.184 (runtime) DefaultChatTransport と UIMessage の型。
- react: ^19.0.0 (runtime) React 19。
- Node.js 20 以上・React 19（TypeScript strict）。npm install @ai-sdk/react ai react。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- AiChat.tsx

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. AiChat.tsx を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（AiChat.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.tsx

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- @ai-sdk/react 4（AI SDK 7）では useChat の input 管理はなく、transport（DefaultChatTransport）で API を指定し sendMessage({ text }) で送る。本文はテキストとして描画し HTML を解釈しない（Markdown を出すならサニタイズ付きの描画を使う）。文字数の上限は画面でも数えるが、最終的な検証はサーバーで行う。chatId を変えると別の会話として扱われる。
- 同梱テスト（AiChat.snippet-test.ts、jsdom）で偽の fetch から SSE を返し、送信と応答の表示・送信本文（id・trigger）、再生成の regenerate-message、停止で要求が中断されエラー扱いにならないこと、400 の JSON の message の表示と再試行ボタン、文字数超過で送信できないこと、エラー文の出し分けを確認。実際のブラウザー・Tailwind の見た目は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（AiChat.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/ai-chat/AiChat.tsx",
    "commit": null,
    "sha256": "77aaed9c83954d121007b35033477993e5dd9c307cef84b982ff9f1a3c33056a",
    "modified": false
  },
  "provenance": [
    {
      "file": "AiChat.tsx",
      "path": "scripts/catalog/stack-library/ai-chat/AiChat.tsx",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
