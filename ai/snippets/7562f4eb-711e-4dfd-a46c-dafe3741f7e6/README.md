# proxy.ts でのログイン保護（Next.js 16 の旧 middleware：保護パスの判定・jose でのセッション Cookie の検証・/login?callbackUrl= へのリダイレクト・API は 401 JSON・matcher）

ID: 7562f4eb-711e-4dfd-a46c-dafe3741f7e6
Revision: 1
Fingerprint: a870d993d72d961771caca81606b6fd7f78d7b576a9a19cdcfdcb4ef49d9d8ce

## 用途
Next.js 16 で middleware から改名された proxy.ts で、保護するパスを境界つきの前方一致で判定し、セッション Cookie を差し替え可能な関数（同梱は jose の HS256 / JWKS 検証）で確かめる。未ログインのページは /login?callbackUrl=<元のパス> へ、API は 401 の JSON を返し、壊れた Cookie を消し、利用者 ID を偽装できないリクエスト ヘッダーで下流へ渡す。
- Next.js App Routerを新しい案件に組み込むときの土台として。
- Next.js 16 で middleware から改名された proxy.ts で、保護するパスを境界つきの前方一致で判定し、セッション Cookie を差し替え可能な関数（同梱は jose の HS256 / JWKS 検証）で確かめる。未ログインのページは /login?callbackUrl=<元のパス> へ、API は 401 の JSON を返し、壊れた Cookie を消し、利用者 ID を偽装できないリクエスト ヘッダーで下流へ渡す。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- jose: ^6.2.18 (runtime) JWT の検証（jwtVerify・createRemoteJWKSet）。
- next: ^16.4.6 (runtime) next/server の NextRequest・NextResponse。
- Node.js 20 以上（ESM・TypeScript strict）。npm install next jose。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- authProxy.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. authProxy.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（authProxy.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- proxy は Node.js ランタイム固定で runtime を指定できない（edge が必要なら旧 middleware.ts のまま）。config.matcher はビルド時に静的解析されるので proxy.ts に字面で書く。proxy の判定は入口の楽観的な確認にすぎず、matcher の変更や Server Action の移動で外れることがあるので、データを返す Server Component・Route Handler・Server Action の中でも必ずセッションを確かめる。HS256 の鍵は 32 バイト以上。
- 同梱テスト（authProxy.test.ts）で jose の SignJWT で作ったトークンと NextRequest を使い、境界つきのパス判定、callbackUrl の絞り込み（//・/\・制御文字）、期限切れ・署名違い・iss 違いの拒否、ページのリダイレクトと API の 401、publicPaths、x-user-id の付与と偽装ヘッダーの除去、壊れた Cookie の削除、ログイン済みの /login からの戻り、Bearer の受け付けを確認。実際の Next.js のビルド（matcher の解析）と外部 IdP の JWKS への接続は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（authProxy.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/nextjs/authProxy.ts",
    "commit": null,
    "sha256": "17eb958b1ac713d00c642c805c0bb50feea518dd65a30835eff39f442f557fae",
    "modified": false
  },
  "provenance": [
    {
      "file": "authProxy.ts",
      "path": "scripts/catalog/stack-library/nextjs/authProxy.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
