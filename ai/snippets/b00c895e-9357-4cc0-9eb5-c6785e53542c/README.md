# useActionState 用の Server Action の土台（Next.js 16・zod 4：FormData の検証・項目ごとのエラー・認可の差し込み口・二重送信の判定・revalidatePath / redirect・例外の伏せ字）

ID: b00c895e-9357-4cc0-9eb5-c6785e53542c
Revision: 1
Fingerprint: bb9b2f9f6f1b97b1c07ea7d48b346d21769e4d76b080fff6b6b972f7cc0fb9d9

## 用途
FormData をオブジェクトに直して zod で検証し、useActionState が受け取る { ok, fieldErrors, message, values } を返す Server Action を createFormAction で作る。認可（authorize）→ 検証 → 二重送信の判定 → 本処理 → revalidatePath → redirect の順に行い、redirect / notFound は unstable_rethrow で投げ直し、想定外の例外は利用者に中身を見せない。使用例に useActionState・useFormStatus のフォームを含む。
- Next.js App Routerを新しい案件に組み込むときの土台として。
- FormData をオブジェクトに直して zod で検証し、useActionState が受け取る { ok, fieldErrors, message, values } を返す Server Action を createFormAction で作る。認可（authorize）→ 検証 → 二重送信の判定 → 本処理 → revalidatePath → redirect の順に行い、redirect / notFound は unstable_rethrow で投げ直し、想定外の例外は利用者に中身を見せない。使用例に useActionState・useFormStatus のフォームを含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- next: ^16.4.6 (runtime) next/cache の revalidatePath と next/navigation の redirect・unstable_rethrow。
- zod: ^4.6.7 (runtime) 入力の検証（zod 4）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install next zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- serverAction.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. serverAction.ts を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（serverAction.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- Server Action は公開 HTTP エンドポイントと同じなので、proxy の保護に頼らず authorize で毎回認証・権限を確かめる。'use server' のファイルからは async 関数しか export できないため、作ったアクションは async 関数で包んで export する。本文の上限は serverActions.bodySizeLimit（既定 1MB）。同梱の二重送信の判定（createMemoryDedupe）は 1 プロセス内だけで効き、複数インスタンスでは Redis や DB の一意制約で置き換える。React 19 は送信後にフォームを初期化するので、失敗時は values を defaultValue に戻す。
- 同梱テスト（serverAction.test.ts）で next/cache と next/navigation を vi.mock し、FormData の変換（配列・空文字・未選択のファイル・内部キー）、検証エラーと書き戻し値（omitValues）、authorize の ActionError、revalidatePath の重複除去、try の外での redirect と handler 内の redirect の投げ直し、外部 URL の拒否、例外の伏せ字、二重送信の判定と失敗時の解放を確認。実際の Next.js での送信と画面（使用例のフォーム）は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（serverAction.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/nextjs/serverAction.ts",
    "commit": null,
    "sha256": "64f6cd97bc588e4103941f02b692841414783b18d9a4748c65e1200866937122",
    "modified": false
  },
  "provenance": [
    {
      "file": "serverAction.ts",
      "path": "scripts/catalog/stack-library/nextjs/serverAction.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
