# サイト一式の生成（多ページの静的サイト・区画の組み合わせ・テーマ・ブログ・sitemap / robots / RSS / 404 / セキュリティヘッダー）

ID: f933a810-f101-4b85-96df-dc0d760e04f0
Revision: 2
Fingerprint: bc8371180e50b3af300853861c25f608fbc1002b8197368a5bbb580477955fcd

## 用途
サイトの内容のデータ（ページ・区画・テーマ・記事）から、公開できる多ページの静的サイト一式を作る。区画は hero・features・steps・pricing・testimonials・faq・stats・gallery・team・timeline・table・text（簡易 Markdown）・cta・access・contact・posts。会社サイト・店舗・クリニック・士業・教室・ポートフォリオ・イベント・採用・サービス紹介・ブログ・ドキュメントの入口などを、区画の組み合わせとテーマの違いだけで作り分ける。h1 は 1 ページ 1 つ、canonical・OGP・構造化データ（WebSite / BreadcrumbList / FAQPage / BlogPosting）、sitemap.xml・robots.txt・feed.xml・404.html・_headers（CSP）を出し、内部リンクの切れとアンカーの不一致は warnings で返す。
- サイト一式の生成（多ページの静的サイト・区画の組み合わせ・テーマ・ブログ・sitemap / robots / RSS / 404 / セキュリティヘッダー）が必要な案件の実装で。
- サイトの内容のデータ（ページ・区画・テーマ・記事）から、公開できる多ページの静的サイト一式を作る。区画は hero・features・steps・pricing・testimonials・faq・stats・gallery・team・timeline・table・text（簡易 Markdown）・cta・access・contact・posts。会社サイト・店舗・クリニック・士業・教室・ポートフォリオ・イベント・採用・サービス紹介・ブログ・ドキュメントの入口などを、区画の組み合わせとテーマの違いだけで作り分ける。h1 は 1 ページ 1 つ、canonical・OGP・構造化データ（WebSite / BreadcrumbList / FAQPage / BlogPosting）、sitemap.xml・robots.txt・feed.xml・404.html・_headers（CSP）を出し、内部リンクの切れとアンカーの不一致は warnings で返す。
- ブログ
- お知らせ
- サイトマップ
- robots.txt
- RSS
- 404ページ
- 歯医者
- 歯科医院
- 病院
- 整骨院
- 美容室
- サロン
- 飲食店
- レストラン
- カフェ
- 会社案内
- 事務所のサイト
- イベント告知
- 告知サイト
- 教室
- スクール
- 個人事業主のサイト
- 静的サイトジェネレーター
- SSG
- Cloudflare Pages
- Netlify
- GitHub Pages
- 多ページ

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- siteBuilder.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル siteBuilder.ts を同じフォルダへ配置し、import パスを調整する。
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
- 画像（写真・ロゴ）は URL かサイト内のパスで渡す。最適化・リサイズ・アップロードは行わない。JavaScript を使わないため、検索・絞り込み・多言語の切り替え・予約カレンダー・決済・会員機能は含まない（必要なら API や別の部品と組み合わせる）。問い合わせフォームは送信するだけなので、受信側で入力検証・自動投稿よけ（website の値が入っていたら捨てる）・CSRF 対策・通知を実装する。アクセス解析・同意バナー・特定商取引法や医療広告などの表記の内容は利用先で用意する。出力の _headers は Cloudflare Pages / Netlify 形式。ほかのホスティングではヘッダーを同じ内容で設定する。accent は白い文字とのコントラスト 4.5 以上を要求する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（siteBuilder.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/siteBuilder.ts",
    "commit": null,
    "sha256": "754754ec2a0488a995bd9de98934a065aa88e2d7dbc14353e2755ec78d38c858",
    "modified": false
  },
  "provenance": [
    {
      "file": "siteBuilder.ts",
      "path": "scripts/catalog/biz-library/siteBuilder.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
