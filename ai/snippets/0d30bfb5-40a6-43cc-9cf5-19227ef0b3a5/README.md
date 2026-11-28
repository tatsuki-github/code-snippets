# generateMetadata の共通化と sitemap.ts / robots.ts（Next.js 16：タイトルのテンプレート・canonical・OG / Twitter・noindex の切り替え・hreflang・サイトマップの件数上限）

ID: 0d30bfb5-40a6-43cc-9cf5-19227ef0b3a5
Revision: 1
Fingerprint: 13e49a782515f8b0d7c5fcc19299183862cf4284ea6f222ab1a7ef0a51abdfcf

## 用途
createSiteMetadata が root layout 用の既定（metadataBase・タイトルのテンプレート・OG / Twitter・robots）とページ用の pageMetadata（canonical・記事の日時・hreflang・ページ単位の noindex）を返す。Next.js の浅いマージで layout の openGraph が消える落とし穴を避けるため毎回組み立て直す。createSitemap は URL の絶対化・重複除去・50,000 件の上限、createRobots は本番以外を全体 Disallow にする。
- Next.js App Routerを新しい案件に組み込むときの土台として。
- createSiteMetadata が root layout 用の既定（metadataBase・タイトルのテンプレート・OG / Twitter・robots）とページ用の pageMetadata（canonical・記事の日時・hreflang・ページ単位の noindex）を返す。Next.js の浅いマージで layout の openGraph が消える落とし穴を避けるため毎回組み立て直す。createSitemap は URL の絶対化・重複除去・50,000 件の上限、createRobots は本番以外を全体 Disallow にする。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- next: ^16.4.6 (runtime) Metadata・MetadataRoute の型。
- Node.js 20 以上（ESM・TypeScript strict）。npm install next。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- metadata.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. metadata.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（metadata.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- generateMetadata の params は Next.js 16 では Promise。ページ本体と同じデータは React の cache() で共有する。'use cache' の generateMetadata では URL オブジェクトを返せないため metadataBase は文字列にしている。canonical にはクエリを含めない。サイトマップが 50,000 件を超えるなら generateSitemaps で分ける（Next.js 16 では id も Promise）。既存の「サイトマップ XML の生成」は XML を自作する版で、こちらは Next.js の規約ファイル向け。
- 同梱テスト（metadata.test.ts）で、パスと URL の正規化、root の既定、ページの canonical・OG・Twitter の組み立て直し、記事の日時と hreflang、ページ単位とサイト全体の noindex、absoluteTitle、テンプレートの検査、サイトマップの絶対化・重複除去・priority と件数の上限、robots の本番と本番以外を確認。実際の Next.js が出力する head と sitemap.xml は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（metadata.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/nextjs/metadata.ts",
    "commit": null,
    "sha256": "3f9528f313df49b51aabe92d3a67854ebfe342a97407b6ae51584a19691b3ce3",
    "modified": false
  },
  "provenance": [
    {
      "file": "metadata.ts",
      "path": "scripts/catalog/stack-library/nextjs/metadata.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
