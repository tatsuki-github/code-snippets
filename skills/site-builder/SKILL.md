---
name: site-builder
description: 「ホームページ／Webサイト／コーポレートサイト／店舗・クリニック・士業・教室のサイト／ポートフォリオ／イベント・採用サイト／ブログ付きサイトを作って」という依頼で使う。code-snippets カタログの siteBuilder 部品で、要件から公開できる多ページの静的サイト一式（HTML・CSS・sitemap・robots・RSS・404・セキュリティヘッダー）を作り、必要なら動的な機能を他の部品で足す。
---

# サイトを作る手順

依頼を受けたら、デザインを一から書かず、`siteBuilder`（`code-snippets` カタログ）に **サイトの内容のデータ** を渡して作る。

## 1. 要件を決める（足りなければ聞く。聞かずに決めてよい項目は既定で進める）

聞くのは次の 4 点だけ。答えがなければ括弧内の既定で進め、最後に「仮置きにした点」として報告する。

1. 誰が何のために見るサイトか（業種・目的・来訪者にしてほしい行動 = 予約 / 問い合わせ / 資料請求 / 応募）
2. 載せる内容の素材（社名・住所・営業時間・サービスと料金・実績・写真）（なければ `○○` などの仮置きで作り、実データに差し替える前提にする）
3. 公開先の URL（`https://example.com` を仮置き）とホスティング（Cloudflare Pages）
4. ブランドの色や雰囲気（業種に合う preset を選ぶ）

## 2. 部品を取得する

1. `search_snippets` で「サイト一式の生成」を検索 → `get_integration_bundle` → `get_snippet_files`（fingerprint を指定）。
2. 実装・使用例・テストを `src/lib/site/` などに置く。使用例（`example.ts`）を `site/build.ts` にして、内容のデータだけを書き換える。
3. `site/build.ts` の最後で `dist/` へ書き出す。`npx tsx site/build.ts` で生成、同梱テストを実行して確認する。

## 3. 依頼からページ構成を決める

| 依頼の種類 | preset | ページ（path）と区画 |
|---|---|---|
| 会社・事務所（コーポレート） | corporate | `/` hero・features・stats・cta ／ `/services/` features または table（料金）・faq ／ `/about/` text（代表挨拶）・timeline・table（会社概要）・team ／ `/news/` posts ／ `/contact/` contact・access |
| 飲食店・サロン・小売店舗 | warm | `/` hero（image）・features・gallery・access ／ `/menu/` table（columns: メニュー・内容・価格）／ `/about/` text ／ `/access/` access・contact |
| クリニック・整骨院・士業 | clinic | `/` hero・features・faq ／ `/services/` table・steps（診療・相談の流れ）／ `/about/` team・timeline ／ `/access/` access（診療時間）・contact。`organization.type` は `Dentist` / `MedicalClinic` / `LegalService` など |
| 教室・スクール・塾 | corporate / warm | `/` hero・features・testimonials ／ `/courses/` pricing・table（時間割）／ `/faq/` faq ／ `/trial/` contact（体験申込）・access |
| ポートフォリオ・制作会社 | creative / minimal | `/` hero・gallery ／ `/works/` gallery（caption に実績名）／ `/about/` text・team ／ `/contact/` contact |
| サービス・SaaS の紹介 | corporate / creative | `/` hero・features・steps・pricing・testimonials・faq・cta ／ `/security/` text ／ `/contact/` contact。1 ページで足りるなら `landingPage` 部品でもよい |
| イベント・セミナー・展示会 | creative | `/` hero・stats・timeline（プログラム）・team（登壇者）・access・cta ／ `/apply/` contact。開催後は `noindex` にせず終了の告知に差し替える |
| 採用サイト | corporate | `/` hero・features・stats ／ `/jobs/` table（募集要項）・steps（選考の流れ）／ `/people/` team・testimonials ／ `/entry/` contact |
| ブログ・お知らせ・読み物 | minimal | `posts`（Markdown の記事）。`/blog/` と記事ページ・`feed.xml` は自動で出る。トップに `posts` 区画で新着を載せる |
| 規約・プライバシー・特商法 | — | `text` 区画だけのページ（`/privacy/` `/terms/` `/legal/`）。文面は利用先の確認が必要 |

- 内容の素材がない区画は **作らない**（空のまま公開しない）。区画を足せば足りるので、後から増やせる。
- どのページも `title`（30 文字前後）と `description`（70〜120 文字）を、そのページ固有の言葉で書く。`warnings` に出た点は公開前に直す。
- 文言は来訪者の言葉で書く（「〜を提供しています」より「〜でお困りの方へ」）。誇大な表現・根拠のない数値・架空のお客様の声は書かない。数値や声は素材にあるものだけ使う。
- 画像は `https://` か `/img/...`。`alt` を必ず書く。装飾だけなら空文字。

## 4. 静的サイトで足りない要件の扱い

`siteBuilder` は JavaScript を使わない。次の要件は **別の部品で足し**、足した部分だけ検証する。

| 要件 | 対応 |
|---|---|
| 問い合わせ・予約フォームの受信 | `contact` 区画の `action` に API を向ける。受信側は `httpApp`（HTTP API の最小フレームワーク）・入力検証・メール送信の部品で作り、`website` の値が入っていたら捨てる |
| 予約の空き枠 | `bookingSlots`（予約枠の計算）+ API。サイトは `/reserve/` へのリンクにする |
| 会員・ログイン | `authApi` など認証の部品 + 別アプリ。サイトからはリンクで接続 |
| 決済・EC | 外部のホスト型（Stripe Payment Links など）へのリンクを `cta` に置く。カート自体を作る依頼は別案件として設計する |
| 検索・絞り込み・多言語 | 件数が少なければ `table` / 言語別のページ（`/en/`）で代替。必要なら別途実装 |
| 更新を非エンジニアが行う | 記事は Markdown ファイルとして置き、ビルドで `posts` に読み込む。画面から編集する CMS が必要なら ヘッドレス CMS の導入を提案する |
| 動画・地図の埋め込み | `_headers` の CSP を緩めずに済むよう、リンク（地図を開く）にする。埋め込むなら `frame-src` を必要な origin だけ追加する |
| アクセス解析・同意バナー | 利用先で追加。追加した外部スクリプトの origin だけを CSP に足す |

カタログに該当する部品がなければ無理に当てはめず、利用先で実装する（`search_snippets` の `match.confidence` が `low` の結果は採用しない）。

## 5. 公開前の確認

- [ ] `buildSite` の `warnings` が空（リンク切れ・アンカー・題名／説明文の長さ・ogImage）
- [ ] 同梱テストと、利用先のビルドが通る
- [ ] PC 幅とスマートフォン幅（390px）で表示し、横スクロール・文字の欠け・画像の欠けがない
- [ ] 仮置きの文言（`○○`・`example.com`・電話番号）が残っていない
- [ ] フォームの送信先が実在し、受信側で検証している
- [ ] `baseUrl` が本番の URL、`robots.txt` / `sitemap.xml` が本番の URL を指している
- [ ] 法令の表記（特定商取引法・医療広告・個人情報の取扱い）は、利用先の担当者が確認している
