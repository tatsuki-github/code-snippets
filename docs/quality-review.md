# 品質レビュー（2026-11）

「案件でそのまま使って問題が起きないか」を、実行・テストで確かめた記録です。
**どのスニペットも「絶対にバグが無い」ことは保証できません。** 保証できるのは、下記の検証を通っていることと、通っていないものが一覧で分かることです。

## 2026-11-09 管理アプリの追加レビュー

管理 API・保存時の入力検証・画面の検索・テストの起動処理を重点的に確認した。644 件の全実装を今回あらためて手動レビューしたものではない。

| 問題 | 修正と回帰確認 |
|---|---|
| 不正 JSON、5 MiB 超過、未対応の文字コード、未対応の schemaVersion が 500 になり、内部エラーのメッセージもそのまま応答に出た | 入力エラーを 400 / 413 / 415 に分類し、内部エラーはサーバーログだけに残す。HTTP で各応答と機密パスの非公開を検証 |
| Host / Origin の拒否判定より先に JSON を解析していた | 拒否判定を先に実行。不正 JSON を含む未許可リクエストも 403 になることを検証 |
| 絞り込み対象外のスニペットに全語一致があると、対象内の部分一致が一覧から消える | お気に入り・カテゴリ・技術・タグで絞ってから検索し、4 条件それぞれの回帰テストを追加 |
| PyYAML が無い環境で、スキップするテストの定義中にも YAML を解析し、テスト収集が失敗した | 解析を `beforeAll` へ移動。依存なしではスキップ、依存ありでは実行できることを確認 |

検証結果: `npm test` は 88 ファイル成功（1,749 件成功・17 件スキップ）。スキップのうちインフラ検査 16 件は、一時 Python 環境に PyYAML 6.0.3 を入れた別実行で確認し、`tests/scaffold-infra.test.ts` の全 22 件が成功した。pytest テンプレートの 1 件は未実行。`npm run build`、`npm run check:snippets`（644 件、TypeScript 1,100 ファイル）、`npm run catalog:check`（644 件）も成功。今回の画面変更は検索ロジックのテストで検証し、実ブラウザでの操作確認は行っていない。

## 1. 検証した内容

| 対象 | 方法 | 結果 |
|---|---|---|
| 全スニペットの TypeScript | `tsc --strict`（`npm run check:snippets`） | 全件通過 |
| 全スニペットの React フック | ESLint `react-hooks/rules-of-hooks`・`exhaustive-deps` | 指摘 1 件（`useEventListener` の意図的な依存省略のみ） |
| 全スニペットの読み込み | 実装ファイルを Node で import | 412 ファイル中、DOM／JSX ランタイム前提の 2 件以外は成功 |
| 自作 UI コンポーネント 59 件 | jsdom + Testing Library の挙動テスト（キーボード・フォーカス・境界値・SSR・警告ゼロ） | `tests/ui/*` 全件通過 |
| 自作言語スニペット 40 件 | Python ユニットテスト、他言語は実際にコンパイル・実行 | `tests/lang.test.ts` 全件通過（Go・Rust・Java・Kotlin・C#・PHP・Ruby・Swift・C・Shell・Python） |
| セキュリティ系ユーティリティ | SSRF・オープンリダイレクト・CORS・XSS・CSV インジェクション・ログ秘匿の攻撃入力テスト | `tests/security-utils.test.ts` 93 件通過 |
| 取り込み元の再配布内容 | 登録コードとソースファイルの一致 | `tests/authored-sync.test.ts` |
| 秘密情報・個人情報 | メール・トークン・鍵・絶対パス・社内名の検索 | 下記の対応 |

## 2. 見つかった不具合と修正

**自作 UI コンポーネント（修正済み・テストで再発防止）**
- `Drawer`: 親が再描画するたびにフォーカスを奪い、内部の入力欄に 1 文字しか入力できない。
- `ConfirmDialog`: 表示中に再度呼ぶと、先の Promise が永久に解決されない。
- `SortableList`: Alt+矢印の並べ替えで例外（非同期処理内で `currentTarget` が null）。
- `Textarea`: 非制御で使うと文字数カウンターが 0 のまま。
- `OtpInput`: 空きのある桁へ入力すると、値とフォーカス位置がずれる。
- `Calendar`: 1/31 から PageDown すると 3 月へ飛ぶ。ARIA の grid 構造が不正。
- `DatePicker`: 入力途中（`2026-02-3`）を別の日付として確定してしまう。
- `Accordion`: 閉じたパネル内の要素へ Tab で到達できる。
- `Carousel`: 子が 1 つだけだと例外。`Breadcrumb`: `maxItems` が小さいと省略されない。
- `TreeView`: フォーカス中のノードが消えるとキーボードで再到達できない。
- `Combobox`: ラベル無しだと解除ボタンの位置がずれる。`Popover`: リサイズで位置が追従しない。
- `useHotkeys`: `?` など記号キーの組み合わせが一致しない。

**取り込み済みスニペット（修正済み）**
- `useIsMountedRef`: 再描画のたびに別オブジェクトを返し、常に false になる。
- `useCountdown`: ESM／ブラウザで未定義の `require` を使っている。
- `useKeyPress`: `?` など記号キーが Shift 押下のため一致しない。
- `Origin許可リストの照合`: ワイルドカードが正規表現（`.*`）で、**ReDoS** になり得る。パスやユーザー情報を含む Origin もワイルドカードに通る。→ 線形時間のグロブ照合へ。
- `同一オリジンreturnToのサニタイズ`: `/.//evil.com` が `//evil.com` として返り、**オープンリダイレクト**になる。
- `テキストのHTMLエスケープ`: `document` に依存して Node／SSR で動かず、クォートを escape しないため属性値で **XSS** になり得る。
- `CSVセルのエスケープ`: `=` `+` `-` `@` で始まる値が **CSV インジェクション**になる。
- `外部URLのSSRF検査`: マルチキャスト・予約済み IPv4、NAT64・6to4・IPv4 互換 IPv6 経由の内部アドレスを通す。
- `rate-limit`: 期限切れエントリーを削除せず、**メモリが増え続ける**。
- `rateLimitClientIp`: IPv6 の大文字小文字違いが別クライアント扱い。
- `ログ用の機密値マスキング`: JSON 文字列中の `"password":"..."` を伏せない。`HTTPヘッダーのログマスキング`: 一般的な認証ヘッダーが不足。

## 3. 整理した内容

- **削除 3 件**: 実在の社員メールアドレスと管理者許可リストを含む `authConstants`（2 件）・`outbounderAdmin`。
- **draft へ降格 104 件**（タグ `app-specific`）: 元アプリのドメイン概念や社内固有名・固定 API パス・独自の環境変数に依存し、そのままでは他案件へ流用できないもの。`readiness: draft` として検索結果にも現れる。参考実装として使い、必要な部分だけを抜き出して改変すること。
  - 例: 誰でも作れる Azure Static Web Apps のオリジンを許可する `isAzureStaticWebAppsCorsOrigin` は、そのまま使うとセキュリティ上危険。
- **完全重複 21 件を削除**、同名で内容が異なる 30 件はプロジェクト名を付けて区別。
- 結果は `reports/app-specific-triage.json`・`reports/dedupe.json`。再実行しても同じ結果になる（冪等）。

## 4. 保証できないこと（利用前に必ず確認する）

- `ready` のスキャン由来スニペット（約 300 件）は、型検査・読み込み・上記の重点テストまでの確認です。**全件の振る舞いテストはありません。** 利用先で単体テストを書いてから使うこと。
- 自作の UI は jsdom で検証しています。**実ブラウザ・実機の見た目や IME・スクリーンリーダーでの挙動は未確認**です。
- Swift・Kotlin・C#・PHP・Java は、1 つのバージョンのツールチェーンで実行確認したものです（Swift 6.2／Kotlin 2.4／.NET 10／PHP 8.5／JDK 27）。古い版では動かない可能性があります。
- SQL は未実行です（ステージング DB で適用して確認する）。
- `外部URLのSSRF検査` は、リダイレクト先の再検査と、検査後に解決済みアドレスへ接続すること（DNS rebinding 対策）を**呼び出し側で行う**前提です。
- 依存ライブラリの脆弱性（`npm audit`）は対象外です。

## 4.5 案件向け定型機能（認証・決済・日本向け・外部連携・生成 AI）48 件

`scripts/catalog/biz-library` に作成。外部ライブラリ不要（Web 標準 API。パスワードハッシュのみ `node:crypto`）。`tests/biz-*.test.ts`（200 件超）で検証。

- **公式テストベクトルと照合**: HOTP（RFC 4226）、TOTP（RFC 6238）、PKCE（RFC 7636）、S3 署名付き URL（AWS 公式の署名例と完全一致）、法人番号のチェックデジット（国税庁の番号）。祝日は 2024〜2026 年の公表一覧と一致することを確認。
- **テストで見つかり修正した不具合**: 祝日の「第 N 月曜」が日曜になる、明治の年数が 5 年ずれる、0800（フリーダイヤル）が携帯番号と判定される、`isJson` が検証関数なしだと不正 JSON を通す。
- **二乗時間／指数時間（ReDoS）の解消**: 個人情報マスキングのメール正規表現（8 万文字で約 3 秒）、`htmlToText`／`extractLinks` の正規表現（壊れた HTML）、robots.txt のワイルドカード（正規表現 → 線形の照合に変更）、`extractJson`（閉じない括弧）。いずれも 8 万文字規模で 1 秒未満になるテストを追加。
- **セキュリティ観点**: JWT は alg 固定（none／HS512 拒否）、Cookie 属性インジェクション拒否、Webhook 署名は定数時間比較＋再送期限、SSRF 対策として Slack Webhook は `hooks.slack.com` 以外へ送らない、ORDER BY は許可リスト、アップロードは拡張子ではなくマジックバイトで判定。
- **未検証**: Stripe／LINE／Slack／Resend／zipcloud／R2／GAS との**実接続**（fetch モックと GAS スタブで検証）。Claude API は公式ドキュメントのリクエスト／イベント形式に基づくモック検証であり、実 API での動作確認は利用先で行う。

## 4.6 案件の雛形（バックエンド・SQL・画面・インフラ・テスト・納品文書）34 件

`scripts/catalog/scaffold-library`（＋ `ui-library` の画面部品 6 件）。テストは `tests/scaffold-*.test.ts`・`tests/ui/screens.test.tsx` など約 170 件。

- **実際に動かして確認**: Dockerfile（Node / Python）は `docker build` → 起動 → ヘルスチェック healthy → 非 root → SIGTERM 停止まで確認。docker-compose は `docker compose config`。SQL 5 本は SQLite（node:sqlite）で制約・トリガー・集計の期待値を実行して確認。pytest テンプレートは pytest で fixture を実行。Node サーバーは実際に listen して HTTP で確認。S3 署名・RFC ベクトルは前節。
- **テストで見つかり修正した不具合**: ミドルウェア内で投げた例外が外側のミドルウェア（アクセスログ・リクエスト ID）を素通りする、`useQuery` が `staleMs` の短い設定で再取得を繰り返す、ログアウト通信の失敗で未処理の例外が出る。
- **文書テンプレート**: 見積もりの表は 3 点見積もりの計算式と一致することをテストで検算。チェックリストは節・項目数・主要な脅威（IDOR・SSRF・CSRF・CSP・ReDoS ほか）の網羅を確認。ただし内容の十分性（法務・税務・セキュリティ診断の代替になるか）は保証しない。
- **未検証**: GitHub Actions の実行（YAML 構造と安全設定は静的に検証）、Cloudflare への実デプロイ、PostgreSQL での SQL 実行、Playwright のブラウザ実行（型検査のみ）。
- **同期**: `scaffold-library/jwt.ts`・`passwordHash.ts` は `biz-library` の複製で、完全一致をテストで強制している。

## 4.7 通し検証（ダミー案件 `examples/invoice-admin`）

MCP サーバー経由でスニペットを取得し、「会員登録・ログイン → 顧客管理 → 請求書発行 → CSV → Docker」を組み立てて、コンテナとブラウザで動作確認した。個別のテストでは見つからなかったつなぎ目の問題:

| 見つかった問題 | 対応 |
|---|---|
| SPA とAPI を 1 プロセスで配信するスニペットが無かった（SPA フォールバック・トラバーサル対策を自作） | `staticFiles.ts` を追加（トラバーサル・HEAD・拡張子付き未存在は 404 のテスト付き） |
| `DataTable` がクライアント側ページングのみで、API が 100 件上限だと 101 件目以降を閲覧できない | サーバー側ページング（`total` / `page` / `onPageChange`）を追加 |
| `billing_schema.sql` の `customers` に `version` 列が無く、CRUD スニペットの楽観ロックと組み合わせられない | `version` 列を追加 |
| 支払期日（翌月末払い）が 12/31（銀行休業日）になる | 例に `yearEnd: true` を追記し、注意書きを更新 |
| DB の一意制約・外部キー違反がそのままだと 500 になる | `crudResource` に「Repository で `HttpError(409)` に変換する」注記を追加 |
| 非 root コンテナで SQLite ファイルを書くための永続ディレクトリが Dockerfile に無かった | `Dockerfile.node` に `/data` + `VOLUME` の例を追記 |
| `apiTestKit` の `body` は UTF-8 BOM を取り除くため BOM を検証できない | 型コメントに `raw.arrayBuffer()` での確認方法を追記 |
| アクセストークン失効後の画面の扱いが不明 | `AuthProvider` の例に 401 → `refresh()` のパターンを追記 |
| （ダミー案件側）Tailwind の `content` と設定ファイルの場所（`vite build web` では作業ディレクトリが異なる） | 案件側で `postcss.config.js` に config パスを明示（スニペットの問題ではない） |

### 4b. 追加の案件（8〜12 本目: knowledge-chat・geo-share・b2b-market・ec-saas・used-car-portal）で見つかった問題

| 見つかった問題 | 対応 |
|---|---|
| `multiTenant` を SQLite につなぐ部品が無い／`UserStore` の SQL を全案件でコピーしていた | 新規 `sqliteTenantAdapter`・`sqliteUserStore`（作成と所属を同一トランザクションに） |
| `answerWithSources` が「資料なし」と「モデルの拒否」を区別できない | `refused` を追加 |
| 登録スクリプトが依存関係・制限事項だけの変更では再登録しなかった | 判定に `dependencies` / `limitations` を追加 |
| GeoJSON の検証・包含・距離・面積の部品が無い | 新規 `geoJson`（`distanceToGeometryMeters` を含む） |
| 状態を持つミドルウェア（`rateLimit`）を特定パスだけに使おうとしてリクエストごとに作り、**カウンターが毎回リセットされた** | `middleware.onPath` を追加し、注意書きを明記 |
| `corpNumber`（前回追加）が既存の `invoiceNumber` と同じ処理の重複だった | `invoiceNumber` に統合して削除 |
| 状態遷移・欠番なしの採番・銀行の振込人名義の照合・再起動をまたぐ冪等キーが無い／`transaction()` が入れ子にできない | 新規 `stateMachine`・`documentNumber`・`sqliteIdempotency`、`kana.normalizePayerName`、`transaction` を SAVEPOINT で入れ子対応 |
| 顧客のサーバーへ Webhook を送る部品が無い／SSRF 対策が `scrape` の内部にあった | 新規 `webhookDelivery`、`safeUrl`（DNS 解決後の IP も検査）に切り出し |
| `cors` が固定の許可一覧しか受け付けず、店舗ごとに許可先が違う構成を作れない | 判定関数を指定可能に |
| `createCheckoutSession` の `expiresAt` は「作成から 30 分以上」なのに、注文時刻から 30 分ちょうどにして Stripe に拒否される実装ミスを防げない | 範囲外は送る前に例外 |
| 複数選択・範囲・ファセット件数つきの検索条件の組み立てが無い／かな正規化が空白を除くため複数語の検索が崩れる | 新規 `facetSearch`（語ごとに正規化） |
| `apiTestKit` が JSON しか送れず、画像アップロードをテストできない | バイト列・Blob・FormData をそのまま送れるように |

未確認: PostgreSQL・GitHub Actions・実クラウドへのデプロイ。リフレッシュトークン／HttpOnly Cookie 認証は未実装（`authApi` の制限として記載済み）。

### 4c. 追加の案件（13〜18 本目: msg-delivery・invoice-inbox・lab-pipeline・tax-rules・price-quote・support-desk）で見つかった問題

| 見つかった問題 | 対応 |
|---|---|
| 招待リンクに「許可する内容」（組織・ロール）を持たせられず、リンクを開く側が書き換えられる設計になりがち | `magicLink` に `payload` |
| URL パターンの一致・表示回数の上限（日次・累計・間隔）の部品が無い | 新規 `urlMatch`・`frequencyCap` |
| イベントソーシング（追記専用・版の楽観ロック・冪等な追記・スナップショット・プロジェクション・再構築）の保存層が無い。**複数イベントの冪等な再送が最初の 1 件しか見つからない不具合**を案件で発見 | 新規 `eventStore`（キーを先頭イベントに付け、バッチの件数を保存） |
| `readJson` は Content-Length が無い（チャンク転送）と巨大な本文を丸ごと読んでから上限を確認していた。ファイル取り込み用の上限つき読み取りも無い | `readBytes`（読みながら打ち切って 413）を追加し、`readJson` も使用 |
| `v.number` の範囲指定では税率 9 のような「決まった値だけ許す」入力が通り、後段で 500 になった | `validateInput` に `oneOf` |
| 依存関係のあるジョブ（解析パイプライン）の実行管理が無い。実装中に**全体の状態が、独立した枝が残っているのに失敗と判定される**不具合と、やり直しても直らない失敗（品質検査の不合格）を再試行してしまう問題を発見 | 新規 `workflowDag`（`runStatus` の定義修正、`retryable: false`）。ワーカー異常終了の扱い（再試行の別枠）と他の処理の貸し出し情報を消さない注意を注意書きに追記 |
| 検査室の ID（ウェル位置・検査桁つきの検体 ID）が無い | 新規 `labIds`（Luhn mod 36） |
| `documentNumber` で「接頭辞・年月なしの素の連番」が取れない | `nextSequence` を公開 |
| 「この日から変わる設定値」（税率・料率）の部品が無く、`jpTax` の税率が 10 / 8 / 0 に固定されて改正後の税率を渡せない。`money` に社会保険料の五捨六入と銀行丸めが無い | 新規 `effectiveDated`（版の検索・遡及の制限・改正をまたぐ期間の区間分割）、`jpTax` は 0〜100 の整数を受け付け、`money.divideRound` に `halfDown` / `halfEven` |
| 取り込みデータの前回との差分と異常（桁違い・急変・重複・欠損・ファイルの欠け）を検知する部品が無い。金額セル（`￥24,800`・`△500`）の解釈も無い | 新規 `feedDiff`、`tableImport.yenCell` |
| `createRowIssues().errors` が関数なのに `errors.length` と書いても型エラーにならず、行エラーがあっても処理が止まらない（案件で発生） | 注意書きに明記し、案件側を修正してテストで固定 |
| 営業時間だけ進む期限・停止区間を除いた経過時間の部品が無い（18 本目 `support-desk`。この案件でスニペットの不具合は見つからなかった） | 新規 `slaClock` |

### 4d. 追加の案件（19〜23 本目: training-lms・parking-contract・mall-app・hoikuen・wms-allocation）で見つかった問題

| 見つかった問題 | 対応 |
|---|---|
| 確認テストの出題（受験ごとに再現できる並べ替え・抽選）と採点（部分点・記述の表記ゆれ・整数での合否）、再受験の判定が無い（19 本目 `training-lms`） | 新規 `quizGrading` |
| 有効期限の「n か月後」が無く、`Date#setMonth` では 1/31 + 1 か月が 3/3 になる。時刻→日本時間の日付の変換を案件ごとに書いていた | `jpHolidays` に `addMonths`（月末にそろえる）・`toJstDate` |
| 種類で形が変わる入力（設問の kind）を検証できず、`v.unknown()` で受けて手で調べるしかなかった | `validateInput` に `discriminated` |
| 月額の日割り（月をまたぐ期間・暦日数/30 日・丸ごとの月は月額）と、解約予告から最短の解約日を求める部品が無い（20 本目 `parking-contract`） | 新規 `proration` |
| 駐車料金（時間帯別単価・24 時間最大・グレース・お買い上げの無料時間）の部品が無い（21 本目 `mall-app`） | 新規 `parkingFee` |
| スニペットを直したあと `check:snippets` を通す前に案件へ取り込み、型エラーのある `v.date` を配ってしまった（20 本目） | 修正し、手順（登録 → `check:snippets` → 生成 → 取り込み）を `examples/wms-allocation/docs/開発手順.md` に明記 |
| 時差つき日時を正規表現 + `Date.parse` で受けると、`2026-02-30T10:00+09:00` が 3/2 に繰り越されて通り、時差なしはサーバーのタイムゾーンで解釈される | `validateInput` に `v.dateTime()` |
| 年度・クラス年齢・学年・法律上の年齢の部品が無い（22 本目 `hoikuen`）。作成中に、法律上の年齢を「誕生日の前日」から数えると閏年の 3/1 生まれを誤ること、クラス年齢の定義の取り違えをテストで発見 | 新規 `schoolYear` |
| `imageMeta.stripImageMetadata` が既定で向きまで消し、スマホの縦向き写真が横倒しになる。説明は「向きだけ残す」で食い違っていた | 既定で向きを残す（`keepOrientation: false` で消す） |
| 在庫引当（賞味期限順・納品期限 1/3 ルール・出荷先ごとの日付逆転防止）の部品が無い（23 本目 `wms-allocation`）。作成後、除外したロットの報告順が入力の順に左右されることを案件のテストで発見 | 新規 `stockAllocation`（除外の報告も引当と同じ順位で並べる） |
| 日付の入力を `pattern` で検査すると `2026-02-30` が通り、後段の日付計算の RangeError が 500 になった（19・20 本目の両方） | `validateInput` に `v.date`（実在する日付・min/max） |

### 4e. 追加の案件（24〜33 本目: condo-fees・receivables・assembly・media-delivery・assessment・supply-order・vuln-tracker・pay-recon・crew-roster・shuro-wage）で見つかった問題

10 案件で新規に 10 部品（`arrears`・`receivables`・`quorumVote`・`mediaAccess`・`scoreNorm`・`reorderPlan`・`cvss`・`reconcile`・`dutyRoster`・`wageShare`）を追加し、案件のテストで見つかった次の誤りを部品側で直した（619 → 629 件）。

| 見つかった問題 | 対応 |
|---|---|
| 入金の充当 `applyPayment` の `dueOnly` が、期限前の請求を除いて「請求済みの月が残ったまま前払いになる」状態を作った。案件側が「前回の計算日の翌日から」の損害金を自前で書き直していた（24 本目 `condo-fees`） | `dueOnly` を廃止して期限前にも充当（損害金 0）。損害金の計算を `accruedFee` として部品に出した |
| 時効の `limitationStatus` が、係属のない判決・終了の記録を黙って無視した。案件が入力ミスを見つけるには自前で状態を調べ直す必要があった（25 本目 `receivables`） | 無視した理由を `notes` に残す |
| 視聴権利の選択が「期限の遅い権利」だったため、見放題で見られるのに未再生のレンタルを選び、視聴時間を消費させた。初回再生で返す `via.until` が「購入から 14 日」のままで、実際の期限（再生から 48 時間）と食い違った（27 本目 `media-delivery`） | 未再生のレンタルを後回しにする順位に変更。初回再生は再生が始まった前提の期限を返す |
| `normalize` の同点の並びが id 順だけで、id が乱数の UUID だと実行ごとに並びが変わる（28 本目 `assessment`） | `tieBreak` を渡せるようにした |
| 補充の提案で、当日（途中）の需要を 0 として含めると平均が下がり発注が多めに出る（29 本目 `supply-order`） | 部品の注意に「前日までの日を渡す」を明記し、案件を修正 |
| 突合の `groupMismatches` が、片方にしか無い注文も「件数が違う」として出し、片方だけの報告と二重になった。決済会社が同じ ID を重複して送ると、台帳側の正しい記録が「入金漏れ」にも出た（31 本目 `pay-recon`） | 両方にあって件数が違うものだけを二重請求の疑いとして出し、重複を報告した ID の反対側の記録は「片方だけ」に数えない |
| テストの期待値を記憶から書いて誤った（CVSS の 1 件。28・32・33 本目の偏差値・連続勤務・按分のテストでも、期待値の書き誤りがあった） | 手計算で式を確かめ、実装が仕様どおりであることを確認してテストを直した。計算過程をテストに残した |

### 4f. 追加の案件（34〜43 本目: card-installment・auto-insurance・transit-timetable・telecom-plans・ad-pacing・freight-loading・log-ingest・llm-qa-lab・product-catalog・interview-scheduler）で見つかった問題

10 案件で新規に 10 部品（`amortization`・`insuranceRating`・`timetable`・`tieredPricing`・`budgetPacing`・`binPack`・`windowAgg`・`testStats`・`contentVersions`・`meetingSlots`）を追加し、案件のテストやシミュレーションで見つかった次の誤りを部品側で直した（629 → 639 件）。

| 見つかった問題 | 対応 |
|---|---|
| 予算ペーシングの配信の確率が「比に反比例」だけで、需要が予算の 10 倍あると期待を大きく先行し、朝 6 時に日予算を使い切った。1 日分のシミュレーションを案件のテストにして初めて発見（38 本目 `ad-pacing`） | 既定を (1/比)^4 に変更し、計画に対する硬い門 `withinPace` を追加。先行を日予算の 1% 以内に固定 |
| 従量課金で 30 秒ごと 22 円を `price: 22`（`per` なし）で渡すと 1 秒 22 円になり、通話料が 30 倍になった（37 本目 `telecom-plans`）。頭打ちを安いプランに付けると使い放題が一度も最安にならない（案件のシードの誤り） | 部品の説明に「30 秒ごと 22 円は price 22・per 30」を例つきで明記。案件のシードを直し、使い放題が最安になるテストを追加 |
| 突合のグループ（注文番号）の食い違いが、片方にしか無い注文でも出て「片方だけ」と二重に報告された。決済会社の重複行が、台帳側の正しい記録を「入金漏れ」にも出した（31 本目 `pay-recon`。33 本目までの追記） | 両方にあって件数が違うものだけを出し、重複を報告した ID の反対側は「片方だけ」に数えない |
| 視聴権利の選択が「期限の遅い権利」だったため、見放題で見られるのに未再生のレンタルを選び視聴時間を消費させた。初回再生の期限が実際とずれた（27 本目。再掲） | 未再生のレンタルを後回しにし、初回再生は再生が始まった前提の期限を返す |
| 時間窓の集計・時刻表・版の公開予約・空き時間の共通部分・積載計画・返済予定表・保険の短期料率・Wilson 信頼区間と McNemar 検定の部品が無い（34〜43 本目） | 新規 10 部品。既知の値（Wilson 8/10 → 0.49〜0.94、McNemar 悪化 10・改善 2 → p ≈ 0.0386、短期料率の境の日、25:10 発の前日の運行日の続き）でテストを固定 |
| 積載計画で、重量の最大の車両と容積の最大の車両が別のとき、両方を同時に満たす車両が無い荷物を「載る」と誤判定する恐れ（単体テストで想定） | 荷物単独でも両方を満たす車両の有無を見て、載らなければ `too_large` で返す |
| 空き時間の候補が、空きの開始（10:15 など）から刻んでキリの悪い時刻を出す/バッファが空きの端に入らない（単体テストで想定） | 開始時刻を刻みの倍数にそろえ、前後のバッファを含めて空きに入るものだけを挙げる |
| 期待値を記憶や暗算で書いて誤ったテストが各案件であった（短期料率の 8 日目・時刻表の件数の既定・McNemar の p 値・空き時間の手計算など） | いずれも部品は仕様どおりだったためテストを直し、手計算の過程をテストに残した |

案件側で作り込んだ誤りも、テストで固定した: 計画の行より先に明細を入れる外部キー違反、確定を最終状態にして取り消せなくする状態遷移、配信サーバー向けの経路をログインなしにしない、レート制限が高頻度の配信のテストを止める、仮押さえの期限切れの確定で枠を確かめ直す。

### 4g. 追加の案件（44〜48 本目: rental-yard・point-service・bookkeeping-agency・foreign-staff・daily-reports）で見つかった問題

5 案件で新規に 5 部品（`rentalFee`・`pointLedger`・`bookkeeping`・`residencePeriod`・`periodCompare`）を追加した（639 → 644 件）。テストやシミュレーションで見つかった問題は次のとおり。

| 見つかった問題 | 対応 |
|---|---|
| 期間が重なる明細の重複判定を「日付・金額・摘要」だけにすると、同じ日に同じ金額の支払いが 2 回あった正しい取引を落とす（46 本目 `bookkeeping-agency` の設計時） | 残高があれば残高まで、無ければ既存の件数で突き合わせる設計にし、1 件/2 件のケースをテストで固定 |
| 摘要のルールの優先順位が曖昧で、同じ摘要が別の科目になりうる | 優先度 → 具体的な（長い）語 → ID 順で決定的にした |
| `isBusinessDay` などのコールバックを `Array#filter` に直接渡すと、第 2 引数（添字）が `options` として渡る（48 本目 `daily-reports` で型エラーとして発見） | `jpHolidays.isBusinessDay` が数のオプションを既定として扱うようにし（`filter(isBusinessDay)` でも壊れない）、テストを追加。`periodCompare` の注意にも追記 |
| 月の合計を前年の同じ月と単純に比べると、曜日の構成（営業日の数）が違って比較にならない | 当月の各日の対応日（前年同曜日 = 364 日前）の合計と比べる設計にした |
| 暗号化した在留カード番号の重複確認で、ハイフン・大文字小文字・全角の違いが別の番号になる | 正規化してからブラインドインデックスを計算し、表記ゆれの二重登録を 409 にした（`fieldCrypto` を再利用できた） |
| 週額・月額のレンタル料金で、日額の積み上げより半端な日数にブロックを使うほうが安い場合がある（44 本目 `rental-yard`） | 動的計画法で最安の組み合わせにし、境の日数（5・6・7・24・26・27）をテストで固定 |
| ポイントの残高を数えるとき、付与日当日から使えること・期限日の翌日に失効することの境（45 本目 `point-service`） | 境の日をテストで固定。失効バッチは何度流しても同じ（冪等）にした |
| 期待値を暗算で書いて誤ったテストが各案件であった（付与日当日のロット・通算の端数・アラートの警告日数・提出遅れの向き） | いずれも部品は仕様どおりだったためテストを直し、手計算の過程をテストに残した |

案件側で作り込んだ誤りも、テストで固定した: 受検の締切を開始時刻から動かさない・提出後の保存を拒否する、招待トークンを平文で保存しない、同じ振込明細・納品書・精算ファイルの二重取り込みを拒否する、締め済みの月の出席・収支を変えない、リスクの受容の期限切れを未対応に戻す。

案件側で作り込んだ誤りも、テストで固定した: 完了報告で並列ステップの貸し出し情報を消す、応答に内部の集約（承認者 ID）を含める、確認後に増えた計算を確認せず承認できる、など。

### 4h. 追加の案件（49〜58 本目: site-schedule・restaurant-orders・welfare-claims・dental-recall・subscription-box・smart-building・inspection-plan・ev-charging・pii-vault・theme-park-tickets）で見つかった問題

10 案件（GEECHS の案件一覧をもとにした）で新規に 10 部品（`projectSchedule`・`billSplit`・`copayCap`・`recallSchedule`・`subscriptionCycle`・`recurrence`・`inspectionCycle`・`chargePlan`・`retentionPolicy`・`dayPricing`）を追加した（644 → 654 件）。既存の部品の不具合・不足と、案件づくりの仕組みの問題は次のとおり。

| 見つかった問題 | 対応 |
|---|---|
| **冪等性キーの例外（`IdempotencyConflictError`、status 422）が `httpApp` では HttpError でないため 500 になる**（50 本目 `restaurant-orders` のテストで発見） | 「`expose: true` と 4xx の `status` を持つ例外はその status とメッセージで返す」規約を `httpApp`（`isExposedClientError`）に追加し、SQLite 版・メモリ版の例外に `expose`・`code` を付けた。名乗らない例外・5xx は従来どおり 500。テスト追加 |
| `parsePhone` は桁数が合えば `kind: unknown` で返すため、「090-1234-567」のような桁不足の番号が入力検証を通る（52 本目 `dental-recall`） | `isValidPhone`（unknown を除く）を追加。注意書き・使用例・テストに反映 |
| クエリの日付を「形式だけ」で検証すると `2026-13-01` が通り、`toISOString()` が RangeError を投げて 500 になる（55 本目 `inspection-plan`。先に作った 3 案件も同じ書き方） | 雛形の `dateQ` を形式・`Date.parse`・往復一致で実在の日付を確かめる形にし、4 案件にも反映。site-schedule のサービス内の検証も修正 |
| 案件の表名 `sessions`（充電・予約のセッション）が `rbac_schema.sql`（ログインのセッション）と衝突する（56 本目 `ev-charging`） | 雛形の `app_schema.sql` の先頭に予約済みの表名を明記 |
| 雛形生成で `--need` の名前を間違えると、取得時に別の部品を黙って取ってしまう（52 本目） | 生成時に `ai/catalog.json` のタイトルと突き合わせ、0 件・複数件ならエラー、一意なら完全なタイトルへ解決する |
| 暗号化項目（`piiKey`）の配線・`jpHolidays`（`toJstDate`）の取得を案件ごとに手で書いていた（51 本目） | 雛形に `--pii` と、基本の取得対象への `jpHolidays` を追加 |
| 部品の反映の手順（登録 → 検査 → 生成 → MCP のビルド）が 4〜5 個のコマンドの手作業で、パイプで検査の失敗を見逃したまま次へ進める（今回、型エラーのある部品を配りかけた） | `npm run catalog:sync`（`&&` でつなぎ、どれかが失敗したら止まる）を追加し、README に記載 |
| `tests/catalog.test.ts` が件数 644 に固定され、部品を足すたびに落ちる | 下限の確認に変更 |
| `check:integration` が nvm 環境で npm の場所（`bin/node_modules/npm`）を誤って解決し失敗する | `npm_execpath`・`../lib/node_modules/npm` の順に探すようにした（実行して通過を確認） |
| 案件側で作り込んだ誤り: 確定バッチが「出荷日が今日以降」の回しか見ず、止まっていた間の回を取りこぼす（53 本目 `subscription-box`）、月末の補正を前回の日付から繰り返すと日付がずれ込む（同）、小数の単価を浮動小数で掛けると 1 円ずれる（51 本目） | 遡り期間（45 日）を設けて直した。月末の補正は基準日から数える設計、単価は 1/100 円の整数で計算する設計にして、テストで固定 |
| 期待値を暗算で書いて誤ったテストが多い（祝日を飛ばす日数・木曜休診の日付・法律どおりの年齢の境・閲覧目的の文字数など） | いずれも部品は仕様どおりだった。テストを直し、手計算の過程と境の日をテストに残した |

案件側で作り込んだ誤りも、テストで固定した: 同じ席に来店を二重に開けない、取り消した明細・回を会計・回数に数えない、締めた月の実績・報告を変えない、受給者証番号・メール・電話を平文で保存しない（匿名化で暗号文と索引値を消す）、元の個人情報の閲覧を目的つきで追記専用に記録する、休館日を定例の予約に入れない、来ない予約を開始から 10 分で解放する、同じ日の定例を作り直さない、拠点の上限を超えて充電を割り当てない、年間パスを利用できない日・二重の入場を拒否する。

### 4i. WordPress → EmDash の移行（59 本目: wp-to-emdash）で見つかった問題

「WordPress を EmDash に移行する案件」を想定して 7 部品（`wxrParse`・`wpMigrationAudit`・`wpRedirects`・`wpContent`・`wpSlugs`・`wpEmdashPatch`・`inventoryDiff`）を追加した（654 → 661 件）。EmDash の公式ドキュメントとソース（WXR パーサー・Gutenberg → Portable Text の変換器・取り込みの API）を調べ、公式の取り込みが担当しない部分（移行前の監査・旧 URL のリダイレクト・本文の前処理・取り込み後の補完・移行後の突き合わせ）を部品にした。**EmDash への実際の取り込みは行っていない**（接続先のサイトが空でないため）。取り込みの挙動に関する記述は公開情報に基づき、「可能性」と書いたものは試験の取り込みで確認する前提。

| 見つかった問題 | 対応 |
|---|---|
| 用語のスラッグが %エンコード済みのとき、さらにエンコードして `/tag/%25e6…` という壊れたリダイレクト規則を作った（CLI の出力を目で見て発見） | 一度デコードしてからエンコードするよう修正し、日本語のタグでテストを追加 |
| 展開できなかった PHP のシリアライズ値が、リピーターのフィールドの値として文字列のまま書かれる | `coerceValue` が未展開のシリアライズ値・配列でない値の repeater / multiSelect を理由つきで拒否するよう修正 |
| ショートコードの名前が `constructor` などだと、件数の集計がプロトタイプのプロパティに足されて壊れる | 集計用のオブジェクトをプロトタイプなしにして固定 |
| JavaScript に所有量指定子（`*+`）が無く、WordPress と同じ構造のショートコードの正規表現がそのままでは書けない | 各繰り返しが必ず `[` を消費する形にして戻りを抑えた |
| 公式の WXR パーサーは `wp:post_name` をそのまま保持するため、日本語スラッグが %エンコードのまま入る可能性がある（ソースで確認。実環境は未確認） | 監査の注意点（`slug_encoded`）にし、整形したスラッグを `content_update` で当てる手順にした |
| 公式の取り込みの挙動（カスタムフィールドが写らない、動的ブロックが HTML ブロックになる、独自タクソノミーの割り当てがスキップされる、private・pending は下書き）を、移行前に把握する手段が無い | 監査（`auditWxr`）の注意点として件数つきで出す |
| 雛形の生成は API 案件向けだった | `scripts/new-example.mjs` に `--tool` を追加 |

### 4j. 60〜69 本目（10 案件）で見つかった問題

製造・海洋・環境・音楽・広告・商業施設・マッチング・タスク管理・文書管理の 10 案件を作り、新規の部品 10 件（`oee`・`waitFree`・`trackEvents`・`harmonicMix`・`emissions`・`channelMix`・`couponRules`・`matchScore`・`taskMerge`・`aclInherit`、661 → 671 件）を追加した。案件側のテストで次の不具合が見つかり、部品を直した。

| 見つかった問題 | 対応 |
|---|---|
| `couponRules.bestCombination` が、クーポンごとの利用回数を無視していた（mall-coupons のテスト） | `usage` を関数でも渡せるようにし、テストを追加 |
| `couponRules` の日をまたぐ時間帯（22:00〜翌 02:00）の意味が曖昧だった | 「開始した日の曜日」で判定する意味に統一してテストを追加 |
| `taskMerge.titleKey` の正規表現に `u` フラグが無く、`\p{P}\p{S}` が効かなかった | `/gu` に修正 |
| `trackEvents.cleanTrack` に範囲外の経度を渡すと入力検査が働く（vessel-tracking のテストの座標が不正だった） | 部品は仕様どおり。テストを 1000 km 北へ修正し、検査をテストで固定 |
| DJ の候補提案に、テンポだけ近く曲の相性が無い候補（`keyRelation: none`）が入った | 案件側で相性の無い候補を除外 |
| `aclInherit` の拒否の優先順位（同じノードでは拒否が勝つ、子の拒否は継承した許可に勝つ）が説明だけで、案件のテストの期待と食い違った | 仕様をテストと説明に明記 |
| 手計算の期待値の誤り（OEE の区間の重なり、構成比の丸め、小数の丸め）が複数 | 部品は正しく、テストの期待値を直した |

## 5. 再実行

```bash
npm test                      # UI・言語・セキュリティ・同期テストを含む全テスト
npm run check:snippets        # メタデータ・型・構文
npm run catalog:review-fixes  # 取り込み済みスニペットの修正を適用（冪等）
npm run catalog:triage        # アプリ固有スニペットの整理（冪等）
npm run catalog:dedupe        # 重複の整理（冪等）
npm run catalog:register-ui   # ui-library の変更をスニペットへ反映
npm run catalog:register-lang # lang-library の変更をスニペットへ反映
npm run catalog:register-biz  # biz-library（認証・決済・日本向け・生成AI）の変更を反映
npm run catalog:register-scaffold # scaffold-library（雛形・SQL・インフラ・テスト・文書）の変更を反映
```

ソース（`scripts/catalog/ui-library`・`lang-library`・`biz-library`・`scaffold-library`）を直したら `catalog:register-*` → `catalog:verify` → `catalog:generate` の順に実行する。反映し忘れは `tests/authored-sync.test.ts` が検出する。
