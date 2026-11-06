/**
 * Register the authored business / integration / AI snippets (scripts/catalog/biz-library/*).
 * Zero-dependency TypeScript (Web standard APIs; node: only where noted). Idempotent by source.path.
 * Usage: tsx scripts/catalog/register-biz-library.ts
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';

type Spec = {
  name: string; title: string; purpose: string; group: 'auth' | 'payment' | 'japan' | 'data' | 'infra' | 'integration' | 'ai';
  tags: string[]; aliases: string[]; extra?: string[]; runtime?: 'node' | 'universal'; ext?: 'ts' | 'js'; tech?: string[]; caution: string;
};
const SPECS: Spec[] = [
  // --- 認証・セキュリティ
  { name: 'jwt', title: 'JWT の署名と検証（HS256）', group: 'auth', purpose: 'HS256 の JWT を署名・検証する。alg 固定・有効期限・iss/aud 検証付き。', tags: ['jwt', 'token', 'hmac'], aliases: ['ログイントークン', 'アクセストークン', 'セッション'], caution: 'HS256 は署名と検証で同じ秘密鍵を使う。第三者へ検証を委ねる場合は RS256/ES256 を使うこと。秘密鍵は 32 バイト以上の乱数を環境変数で管理する。失効（ログアウト）は別途ブラックリスト／短い有効期限で対応する。' },
  { name: 'passwordHash', title: 'パスワードのハッシュ化と検証（scrypt）', group: 'auth', purpose: 'scrypt でパスワードをハッシュ化し、定数時間で検証する。再ハッシュ判定付き。', tags: ['password', 'scrypt', 'hash'], aliases: ['パスワード保存', 'ログイン認証'], runtime: 'node', caution: 'Node.js 標準の node:crypto が必要（Workers では使えない）。1 回あたり約 100ms の CPU を使うため、ログイン試行のレート制限と併用すること。' },
  { name: 'totp', title: '二要素認証 TOTP（Google Authenticator 対応）', group: 'auth', purpose: 'RFC 6238 の TOTP を生成・検証し、otpauth URI を作る。', tags: ['2fa', 'totp', 'otp'], aliases: ['二段階認証', '2FA', '認証アプリ', 'ワンタイムパスワード'], caution: '検証成功時の counter を保存し、同じコードの再利用を拒否すること。シークレットは暗号化して保存し、リカバリーコードも別途用意する。' },
  { name: 'cookies', title: 'Cookie のパースと生成・署名付き Cookie', group: 'auth', purpose: 'Cookie を安全な既定値（HttpOnly・Secure・SameSite）で生成・解析し、HMAC 署名を付ける。', tags: ['cookie', 'session', 'hmac'], aliases: ['セッションCookie', 'Set-Cookie'], caution: '署名は改ざん検知のみで暗号化ではない。機密値を入れず、セッション ID などの参照値だけを入れる。' },
  { name: 'rbac', title: 'ロールベースのアクセス制御（RBAC）', group: 'auth', purpose: 'ロール継承・ワイルドカード権限・所有者判定を持つ認可チェック。許可しないものは常に拒否。', tags: ['rbac', 'authorization', 'permission'], aliases: ['権限管理', '認可', 'ロール', 'アクセス制御'], caution: '認可はサーバー側の API で必ず実行すること（画面の出し分けだけでは不十分）。テナント分離（他社データの参照禁止）は別途クエリ条件で担保する。' },
  { name: 'oauthPkce', title: 'OAuth 2.0 認可コードフロー（PKCE）の補助', group: 'auth', purpose: 'PKCE の生成、認可 URL の組み立て、state 検証、コールバック解析、トークン要求本文の生成。', tags: ['oauth', 'pkce', 'oidc', 'login'], aliases: ['Googleログイン', 'ソーシャルログイン', 'SSO', 'LINEログイン'], caution: 'state と code_verifier はサーバー側セッションに保存すること。ID トークンの署名・nonce・iss/aud の検証は別途必要（JWKS による検証は本スニペットに含まない）。' },
  { name: 'passwordReset', title: 'パスワードリセットトークンとパスワードポリシー', group: 'auth', purpose: 'ワンタイムトークン発行（ハッシュ保存）・有効期限/使用済み検証と、長さ重視のパスワードポリシー。', tags: ['password-reset', 'token', 'policy'], aliases: ['パスワード再設定', 'メール確認', '招待リンク'], caution: '利用成功後は usedAt を記録し、既存セッションを失効させる。メール存在有無が分かる応答は避ける。再設定要求にはレート制限を付ける。' },
  { name: 'webhookSignature', title: 'Webhook 署名検証（Stripe・Slack・LINE・汎用 HMAC）', group: 'auth', purpose: 'Stripe / Slack / LINE / 汎用 HMAC の Webhook 署名を定数時間で検証する（再送攻撃対策のタイムスタンプ確認付き）。', tags: ['webhook', 'hmac', 'stripe', 'slack', 'line'], aliases: ['署名検証', 'Webhook受信'], caution: '必ずパース前の生ボディ文字列で検証すること（JSON.parse 後の再 stringify は不可）。イベント ID での重複排除も併用する。' },
  { name: 'pin', title: '短い暗証番号（PIN）の発行・HMAC 保存・照合・ロック判定', group: 'auth', purpose: '推測されにくい PIN の生成、サーバー秘密（pepper）を使った HMAC での保存と定数時間照合、連続失敗のロック判定。', tags: ['pin', 'hmac', 'lockout', 'kiosk'], aliases: ['暗証番号', 'タイムカードPIN', '打刻認証', '数字コード', 'ロック'], runtime: 'node', caution: 'PIN は桁数が少ないため、保存を遅いハッシュにしても総当たりには強くならない。防御の本体は連続失敗のロック（onFailure）と、pepper を DB と別の場所に置くこと。ロック状態は DB に保存する（メモリだと再起動・複数台で消える）。IP ごとのレート制限と併用し、同じ拠点から多数が同時にアクセスしても弾かない上限にする。' },
  { name: 'textSearch', title: '日本語の全文検索（文字 2-gram + BM25）', group: 'data', purpose: '形態素解析器や埋め込み API なしで、社内マニュアル・FAQ を日本語で検索する。語の途中の一致や言い換え（返金の手順 → 返金手続き）も拾い、RAG の資料取得に使える。', tags: ['search', 'bm25', 'ngram', 'rag', 'japanese'], aliases: ['全文検索', 'あいまい検索', 'マニュアル検索', 'FAQ検索', 'RAG検索', 'Elasticsearch代替'], extra: ['chunkText'], caution: 'メモリ上の索引（再起動で作り直す。数万件程度まで）。意味の近さ（同義語・言い換え）までは捉えないので、精度が足りない場合は埋め込みによるベクトル検索（vectorSearch）と併用する。語彙のずれが大きい質問は取りこぼす。' },
  { name: 'fieldCrypto', title: '個人情報の項目暗号化（AES-256-GCM・鍵ローテーション・ブラインドインデックス）', group: 'auth', purpose: '受給者証番号・住所・マイナンバーなどを列単位で暗号化して保存し、暗号化したまま完全一致で検索する（HMAC の索引値）。鍵 ID を暗号文に含め、鍵の追加・入れ替えに対応する。', tags: ['encryption', 'aes-gcm', 'pii', 'key-rotation', 'blind-index'], aliases: ['暗号化', '個人情報保護', '機微情報', 'DB暗号化', 'カラム暗号化', '鍵管理'], runtime: 'node', caution: '鍵は環境変数やシークレット管理で渡し、DB・リポジトリに置かない（鍵を失うとデータを復元できない。バックアップも別管理）。aad に表名:列名:行ID を渡して貼り替えを防ぐ。ブラインドインデックスは完全一致のみで、値の種類が少ない項目（性別など）は総当たりで推測される。aad に行 ID を使う場合、INSERT 前は ID が決まらないため、同じトランザクションで「行を作る → ID を使って暗号化して UPDATE」するか、アプリ側で採番した UUID を主キーにする。暗号化は DB の漏えい対策であり、アプリが乗っ取られた場合は守れない。' },
  { name: 'xlsxRead', title: 'Excel（.xlsx）の読み取り（ライブラリ不要・日付・飛んだセル・上限つき）', group: 'data', purpose: 'Excel ファイルをシートごとの行列に読み、日付書式のセルは ISO 日付にする。見出し行からオブジェクト化するヘルパー付き。業務システムへの Excel 取り込みに使う。', tags: ['excel', 'xlsx', 'import', 'zip'], aliases: ['Excel取込', 'エクセル読み込み', 'xlsx', 'スプレッドシート取り込み', '利用者一覧インポート'], runtime: 'node', caution: '読むだけ（書き出しは別）。書式・数式の再計算・マクロ・画像は扱わず、数式は保存済みの結果を読む。暗号化・ZIP64 は非対応。先頭が 0 の番号（0012）は Excel 側で数値になっていると失われるので、文字列セルで入力してもらうか、桁数で補完する。古い .xls は読めない。' },
  { name: 'tableImport', title: 'Excel / CSV 一括取り込みの下ごしらえ（文字コード判定・見出しゆれ・日付・先頭0・行エラー集約）', group: 'data', purpose: 'アップロードされた xlsx / CSV を見出し付きの行にし、見出しの別名、和暦を含む日付、Excel で先頭の 0 が落ちた番号の補正、行ごとのエラー・警告の集約を行う。「1 行でもエラーなら全件登録しない」運用の部品。', tags: ['import', 'excel', 'csv', 'upload', 'validation'], aliases: ['一括登録', 'インポート', 'Excel取込', 'CSV取込', 'ドライラン', '利用者一覧取り込み'], extra: ['csv', 'xlsxRead', 'wareki'], runtime: 'node', caution: '認証・ファイルサイズの上限・保存は呼び出し側で行う（ここは読み取りと補正だけ）。最初のシートの 1 行目を見出しとみなす。数値として保存された番号の桁数補正は、桁数が決まっている項目だけに使う。検証ルールは項目ごとに書く（このモジュールは業務ルールを持たない）。' },
  { name: 'idempotency', title: '冪等性キーによる二重実行防止', group: 'auth', purpose: '同じ Idempotency-Key のリクエストを 1 回だけ実行し、同時実行も統合する。', tags: ['idempotency', 'retry', 'payment'], aliases: ['二重送信防止', '二重課金防止', '重複リクエスト'], caution: 'メモリ実装のため複数台・再起動をまたぐ保証はない。本番では Redis や DB の一意制約に差し替えること。' },
  // --- 金額・決済
  { name: 'money', title: '金額の整数演算・按分・通貨整形', group: 'payment', purpose: '金額を最小通貨単位の整数で扱い、丸め・按分（最大剰余法）・文字列変換・整形を行う。', tags: ['money', 'currency', 'rounding'], aliases: ['金額計算', '端数処理', '按分', '円'], caution: '対応通貨は EXPONENT の表に定義したものだけ。必要な通貨を追加する。Number の安全整数範囲を超える金額（桁数が極端に大きい）は bigint 化が必要。' },
  { name: 'jpTax', title: '消費税・インボイス計算（税率別に端数処理）', group: 'payment', purpose: '標準税率 10%・軽減税率 8% の請求書集計。税率ごとに 1 回だけ端数処理する。', tags: ['tax', 'invoice', 'japan', '消費税'], aliases: ['消費税計算', '軽減税率', 'インボイス制度', '税込税抜'], extra: ['money'], caution: '制度・税率は変更され得る。端数処理方法（切り捨て等）は取引先との取り決めに合わせて指定すること。税務上の最終判断は税理士へ確認する。' },
  { name: 'invoiceNumber', title: '法人番号・インボイス登録番号の検証', group: 'payment', purpose: '法人番号のチェックデジット検証と、T+13桁の適格請求書発行事業者番号の正規化。', tags: ['invoice', 'japan', 'validation'], aliases: ['適格請求書', '登録番号', '法人番号', 'T番号'], caution: '形式とチェックデジットのみ検証する。登録の実在確認は国税庁の公表サイト／Web-API で行うこと。' },
  { name: 'stripeApi', title: 'Stripe API クライアント（Checkout・サブスク状態）', group: 'payment', purpose: 'SDK なしで Stripe を呼ぶ最小クライアント。フォームエンコード・冪等性キー・Checkout 作成・利用可否判定。', tags: ['stripe', 'payment', 'checkout', 'subscription'], aliases: ['決済', 'サブスクリプション', 'クレジットカード'], caution: 'テストモードのキーで実接続を確認してから本番化すること。金額はクライアント入力を信用せず、サーバー側の price ID で指定する。API バージョンは固定を推奨。' },
  // --- 日本向け
  { name: 'jpHolidays', title: '日本の祝日判定・営業日計算', group: 'japan', purpose: '2003〜2099 年の祝日（振替休日・国民の休日・特例）判定と営業日加減算、月末営業日補正。', tags: ['holiday', 'calendar', 'business-day', 'japan'], aliases: ['祝日', '営業日', '支払期日', '休日判定'], caution: '法改正や臨時の祝日は反映されない（2026 年までの公表分と照合済み）。年末年始・会社休日は引数で指定する（支払期日の計算は yearEnd: true で 12/29〜1/3 も避ける）。2100 年以降は例外。' },
  { name: 'wareki', title: '和暦と西暦の相互変換', group: 'japan', purpose: '令和・平成・昭和・大正・明治（1873 年以降）の和暦と西暦を変換する。元年・表記ゆれ対応。', tags: ['wareki', 'date', 'japan'], aliases: ['和暦', '元号', '令和', '生年月日'], caution: '1873-01-01 より前は未対応。元号の改元日の境界は公式の日付を使用している。' },
  { name: 'kana', title: '全角・半角・かな変換と検索用正規化', group: 'japan', purpose: '全角/半角英数、ひらがな/カタカナ、半角カナ（濁点）変換と、名寄せ・検索用の正規化。', tags: ['kana', 'zenkaku', 'normalize', 'japan'], aliases: ['全角半角', 'ひらがなカタカナ', 'フリガナ', '名寄せ'], caution: '漢字の読みや異体字の同一視は行わない。検索の厳密な同一性は用途に応じて別途考慮すること。' },
  { name: 'postalCode', title: '郵便番号の検証と住所検索', group: 'japan', purpose: '郵便番号の正規化・検証・整形と、zipcloud API による住所候補の検索。', tags: ['postal-code', 'address', 'japan'], aliases: ['郵便番号', '住所入力', '住所自動入力'], caution: '住所検索は外部の無料 API（zipcloud）に依存する。障害・仕様変更・利用制限に備え、手入力へフォールバックできる設計にする。業務利用では提供元の利用規約を確認する。' },
  { name: 'jpPhone', title: '電話番号の正規化・種別判定・整形', group: 'japan', purpose: '日本の電話番号を正規化し、携帯/固定/IP/フリーダイヤルの種別判定・整形・E.164 変換を行う。', tags: ['phone', 'validation', 'japan'], aliases: ['電話番号', '携帯番号', 'SMS認証'], caution: '固定電話の市外局番は網羅していないため、03/06 以外は整形せず null を返す。番号の実在や利用可否は判定しない。' },
  // --- データ・API
  { name: 'csv', title: 'CSV の読み書き（RFC 4180・Excel/Shift_JIS 対応）', group: 'data', purpose: '引用符・改行・BOM に対応した CSV パーサーと、Excel で開ける CSV 出力（数式インジェクション対策付き）。', tags: ['csv', 'import', 'export', 'excel'], aliases: ['CSV取込', 'CSV出力', 'Excel', 'Shift_JIS'], caution: '全体をメモリに読み込む。数十万行以上はストリーミング処理を検討する。文字コード変換は Shift_JIS のデコードのみ（出力は UTF-8 BOM 付き）。' },
  { name: 'pagination', title: 'ページネーション（page/limit・カーソル）', group: 'data', purpose: 'page/limit の安全な解釈と、不透明カーソル（limit+1 方式）による次ページ判定。', tags: ['pagination', 'cursor', 'api'], aliases: ['ページング', '一覧API', '無限スクロール'], caution: 'カーソルは署名されない。内容は型検証し、権限判定には使わないこと。カーソル型は並び順が一意になるキー（例: created_at + id）を使う。' },
  { name: 'listQuery', title: '一覧 API の並び替え・絞り込みクエリ解釈', group: 'data', purpose: '許可リストによる sort/filter クエリの解釈（ORDER BY インジェクション対策）と LIKE エスケープ。', tags: ['sort', 'filter', 'api', 'sql-injection'], aliases: ['検索条件', 'ソート', '絞り込み'], caution: '返すのは検証済みの列名と値。SQL へは列名の許可リスト照合結果のみを連結し、値は必ずプレースホルダーで渡すこと。' },
  { name: 'auditDiff', title: '監査ログ用のオブジェクト差分', group: 'data', purpose: '更新前後のオブジェクト差分を変更点の一覧にし、機密キーを伏せ字にする。', tags: ['audit', 'diff', 'log'], aliases: ['変更履歴', '監査ログ', '差分'], caution: '配列は全体比較（要素単位の差分は出さない）。機密キー名は redactKeys で用途に合わせて指定する。' },
  { name: 'errors', title: 'API エラー型・レスポンス変換・Result 型', group: 'data', purpose: 'HTTP ステータス付き AppError と、内部情報を隠したエラーレスポンス変換、Result 型。', tags: ['error', 'http', 'api', 'result'], aliases: ['エラーハンドリング', 'エラーレスポンス', '例外処理'], caution: '想定外エラーは onUnexpected でログへ出力すること（応答には出さない）。ログ側でも個人情報・秘密情報をマスクする。' },
  { name: 'canonicalJson', title: '正規化 JSON とハッシュ（凍結・再実行の一致確認・署名の土台）', group: 'data', purpose: 'キー順・空白に依存しない正規化 JSON（RFC 8785 の部分集合）と SHA-256 ハッシュ、構造の等価判定、JSON Pointer 形式の差分。undefined / NaN / Date / 循環参照 / 壊れた文字列は例外にする。', tags: ['canonical-json', 'sha256', 'hash', 'diff', 'determinism'], aliases: ['正規化JSON', 'JCS', 'ハッシュ', '凍結', 'スナップショット', '再現性', '差分比較', '同一性'], runtime: 'node', caution: '数値は JS の number で、金額は円の整数で持つこと（小数の丸め差を入れない）。配列の順序は意味を持つので並べ替えない（集合を表す配列は呼び出し側で先にソートする）。Date や Map は渡さず、ISO 文字列や配列にして渡す。diffJson の配列比較は添字ごと（挿入があると以降がすべて差分になる）。ハッシュ値は「sha256:」付きで保存し、将来のアルゴリズム変更に備える。' },
  { name: 'hashChain', title: '改ざん検知つき追記型ログ（ハッシュチェーン・外部アンカー）', group: 'auth', purpose: '各行のハッシュに直前の行のハッシュを含め、書き換え・削除・差し込みを検証で検出する追記型ログ（SQLite）。更新・削除禁止と連番の飛び検査のトリガー SQL 付き。外部保管のアンカー（seq とハッシュ）で、末尾の切り詰めや全行の作り直しも検出する。', tags: ['audit', 'hash-chain', 'tamper-evident', 'append-only', 'event-log'], aliases: ['監査証跡', '改ざん検知', '追記型ログ', 'ブロックチェーン風', 'イベントログ', '履歴', '証跡'], runtime: 'node', extra: ['canonicalJson'], caution: 'DB 管理者がトリガーを外して全行を整合するよう作り直すと、DB の中だけでは見抜けない。アンカー（GET で取れる最新の seq とハッシュ）を DB の外（別システム・別アカウントの WORM ストレージ・紙）に定期保管し、verifyChain に渡して照合すること。appendEvent は BEGIN IMMEDIATE のトランザクションの中で呼ぶ（採番の競合防止）。時刻はアプリが渡す。payload に個人情報を入れない（追記専用なので後から消せない。必要なら ID や分類だけにする）。テナントごとに独立したチェーン。' },
  { name: 'ruleExpr', title: '3 値論理のルール式（未確定を合格に流さない判定カーネル）', group: 'data', purpose: 'ルールを JSON のデータで持ち、確定／未確定／欠損の 3 値論理（Kleene）で評価する。未確定は true/false に丸めず、理由として入力パスを返す。比較・整数演算・any/all/count/sum・辞書参照と、人が読める文字列化、ビルダー付き。', tags: ['rule-engine', 'three-valued-logic', 'deterministic', 'kleene', 'dsl'], aliases: ['ルールエンジン', '監査ルール', '判定ロジック', '3値論理', 'Kleene', '未確定', '決定論的', '検証エンジン'], runtime: 'universal', caution: '整数（円）だけを扱う。小数・安全でない整数は入力の検証で拒否しておくこと（評価中の型エラーは KernelError）。外部から来たルール JSON はそのまま評価せず、rulePackage の packageShapeIssues → lintPackage を通す。現在時刻・乱数・外部通信を式に持ち込まない（基準日や期限超過は入力として渡す）。「未確定」を“合格”にしたい例外は、式ではなく承認ワークフロー側で扱う。' },
  { name: 'rulePackage', title: 'ルールパッケージの管理（lint・署名・互換性判定・適用開始日）', group: 'data', purpose: 'ルール一式を版つきデータとして扱うための検査と管理: 形式検査、静的 lint（未知の演算・未束縛変数・スコープ違反）、ハッシュと HMAC 署名、意味変更と表示変更の判別、版上げ規則、基準日に有効な版の選択。', tags: ['rule-package', 'versioning', 'signature', 'lint', 'compatibility'], aliases: ['ルール管理', 'ルールの版管理', '署名', '適用開始日', '互換性', '意味変更', 'ルール定義書'], runtime: 'node', extra: ['canonicalJson', 'ruleExpr'], caution: '署名鍵は DB・JWT 鍵とは別の値にして DB の外に保管する。実行のたびにハッシュと署名を検証し、不一致なら実行を中止する。登録済みの版は更新させない（DB トリガーで禁止する）。意味変更は過去の結果の解釈を変えるため、適用開始日を直前の版より後にする。lint は構文的な誤りだけを見る（ルールの意味の正しさは評価セットで確かめる）。' },
  { name: 'envConfig', title: '環境変数の検証と型付き設定', group: 'data', purpose: '起動時に環境変数を検証して型付きの設定にする。不足・不正をまとめて報告し秘密値は伏せる。', tags: ['env', 'config', 'validation'], aliases: ['環境変数', '設定管理', '起動時チェック'], caution: 'process.env を既定の入力にしている。Workers など別環境では source 引数に env オブジェクトを渡す。' },
  // --- インフラ
  { name: 'email', title: 'メール送信の安全な土台（検証・テンプレート・Resend）', group: 'infra', purpose: 'アドレス検証、ヘッダーインジェクション対策、HTML エスケープ付きテンプレート、Resend API 送信。', tags: ['email', 'resend', 'template'], aliases: ['メール送信', 'メール通知', '確認メール'], caution: '送信ドメインの SPF/DKIM/DMARC 設定が別途必要。実際の送信は検証用アドレスで確認すること。SES・SendGrid へは sendWithResend を参考に差し替える。' },
  { name: 'cron', title: 'cron 式のパースと次回実行時刻', group: 'infra', purpose: '5 フィールド cron 式を解析し、次回実行時刻を計算する（曜日名・刻み・範囲対応）。', tags: ['cron', 'schedule'], aliases: ['定期実行', 'スケジュール', 'バッチ'], caution: 'タイムゾーンは実行環境のローカル時刻（utc:true で UTC 基準）。秒フィールドや @daily などの別名は未対応。夏時間の境界は存在しない時刻をスキップする。' },
  { name: 'jobQueue', title: 'インメモリジョブキュー（並列数・再試行・停止）', group: 'infra', purpose: '同時実行数制限・指数バックオフ再試行・遅延実行・グレースフル停止を持つジョブキュー。', tags: ['queue', 'retry', 'concurrency'], aliases: ['非同期処理', 'バックグラウンドジョブ', 'ワーカー'], caution: 'プロセス再起動でジョブは失われる。重要な処理（決済・通知の確実な送達）は DB／外部キュー（SQS・BullMQ 等）を使うこと。' },
  { name: 's3Presign', title: 'S3 互換ストレージの署名付き URL（SigV4）', group: 'infra', purpose: 'SDK なしで S3 / R2 / MinIO の署名付き URL を生成する。AWS 公式の署名例と一致を確認済み。', tags: ['s3', 'r2', 'upload', 'presign'], aliases: ['ファイルアップロード', '署名付きURL', 'Cloudflare R2', 'Azure Blob 代替'], caution: 'アップロード可能なサイズ・Content-Type の制限は署名付き URL だけでは強制できない（POST ポリシー等を検討）。キーはサーバーで生成する。R2/MinIO は実環境で接続確認すること。' },
  { name: 'fileValidation', title: 'アップロード検証とファイル名の無害化', group: 'infra', purpose: 'マジックバイトによる種別判定・サイズ上限・拡張子偽装検出と、安全なファイル名/保存キー生成。', tags: ['upload', 'validation', 'security'], aliases: ['ファイルアップロード', '拡張子チェック', 'ファイル名サニタイズ'], caution: '判定対象は主要な画像/PDF/ZIP/MP4。docx・xlsx は ZIP として判定されるため拡張子との整合は別途確認する。ウイルススキャンや画像の再エンコードは含まない。' },
  // --- 外部連携
  { name: 'slack', title: 'Slack 通知と Block Kit', group: 'integration', purpose: 'Incoming Webhook への通知送信（URL 検証付き）と Block Kit 部品、mrkdwn エスケープ。', tags: ['slack', 'notification', 'webhook'], aliases: ['Slack通知', 'アラート通知', 'Webhook送信'], caution: 'Webhook URL は秘密情報として環境変数に置く。ユーザー入力は escapeSlack を通して埋め込む。' },
  { name: 'lineBot', title: 'LINE Bot（Webhook・返信・分割送信）', group: 'integration', purpose: 'LINE Messaging API の Webhook 受信イベント抽出、返信/プッシュ、5000 文字・5 件制限に合わせた分割。', tags: ['line', 'bot', 'messaging'], aliases: ['LINEボット', 'LINE通知', 'チャットボット'], extra: ['webhookSignature'], caution: '実際の LINE チャネルとの接続は未検証（API 仕様に基づき fetch モックで検証）。再送イベントは webhookEventId で重複排除すること。' },
  { name: 'gasSheets', title: 'Google Apps Script: シートの読み書きと Web API', group: 'integration', purpose: 'スプレッドシートをテーブルとして読み書きし、排他制御つき追記と doPost の簡易 Web API を提供する。', tags: ['gas', 'spreadsheet', 'google'], aliases: ['GAS', 'スプレッドシート連携', 'Apps Script'], ext: 'js', tech: ['Google Apps Script'], caution: 'GAS 環境の API はスタブで検証（実環境の実行は未確認）。Web アプリは「全員がアクセス可」で公開する場合、本文のトークン照合が唯一の認証になる点に注意。クォータに注意。' },
  { name: 'scrape', title: 'スクレイピング基盤（robots.txt・丁寧な取得・抽出）', group: 'integration', purpose: 'robots.txt の解釈、ホスト単位のレート制御付き取得、HTML のテキスト/リンク抽出。', tags: ['scraping', 'crawler', 'robots'], aliases: ['クローラー', 'Webスクレイピング', 'データ収集'], caution: '正規表現ベースの簡易抽出のため複雑な HTML には不向き（cheerio / Playwright を使う）。対象サイトの利用規約・著作権・個人情報の取扱いを必ず確認する。JavaScript 描画ページは取得できない。' },
  // --- 生成 AI
  { name: 'claudeClient', title: 'Claude API クライアント（再試行・タイムアウト）', group: 'ai', purpose: 'Claude Messages API を SDK なしで呼ぶ。429/5xx/529 の再試行（retry-after 対応）・タイムアウト・型付きエラー。', tags: ['claude', 'anthropic', 'llm', 'api'], aliases: ['Claude API', '生成AI', 'LLM呼び出し', 'Anthropic'], caution: 'API キーは必ずサーバー側で保持する（ブラウザへ渡さない）。モデル ID・API バージョンは公式ドキュメントで最新を確認する。公式 SDK が使える環境では SDK を優先してよい。' },
  { name: 'sse', title: 'SSE（Server-Sent Events）パーサー', group: 'ai', purpose: 'チャンク境界・CRLF・複数行 data に対応した SSE パーサーと、ReadableStream の非同期イテレーター。', tags: ['sse', 'streaming', 'parser'], aliases: ['ストリーミング', 'Server-Sent Events', 'EventSource'], caution: '再接続（Last-Event-ID）や retry フィールドの制御は含まない。' },
  { name: 'claudeStream', title: 'Claude ストリーミング応答（テキスト差分）', group: 'ai', purpose: 'Claude のストリーミング応答をテキスト差分の非同期イテレーターで受け取り、最後に usage と stop_reason を返す。', tags: ['claude', 'streaming', 'llm'], aliases: ['ストリーミング応答', 'チャットUI', 'タイプライター表示'], extra: ['claudeClient', 'sse'], caution: 'ストリーミング開始後のエラーは再試行されない（呼び出し側で扱う）。ツール利用ブロックの差分は未対応。' },
  { name: 'toolLoop', title: 'Claude ツール利用（function calling）ループ', group: 'ai', purpose: 'モデルの tool_use 要求を並列実行して結果を返し、最終回答が出るまで繰り返す。最大ターン数・エラー返却付き。', tags: ['claude', 'tool-use', 'agent', 'function-calling'], aliases: ['エージェント', 'ツール呼び出し', 'AIエージェント'], extra: ['claudeClient'], caution: '副作用のあるツール（送信・削除・課金）は run の中で権限・上限確認を行うこと。ツール入力は信用せず検証する。' },
  { name: 'structuredOutput', title: 'LLM の構造化出力（JSON 抽出・検証・再生成）', group: 'ai', purpose: 'LLM 出力から JSON を取り出して JSON Schema 互換の検証を行い、不正なら誤りを伝えて再生成する。', tags: ['llm', 'json', 'schema', 'validation'], aliases: ['JSON出力', '情報抽出', '分類', 'AI出力検証'], extra: ['claudeClient'], caution: '対応するスキーマ機能は主要なものに限る（oneOf/$ref 等は未対応）。ツール利用による強制 JSON 出力の方が堅牢な場合がある。' },
  { name: 'promptTemplate', title: 'プロンプト組み立てとインジェクション対策', group: 'ai', purpose: '変数埋め込みと、信頼できない入力の区切り・閉じタグ偽装の無効化。', tags: ['prompt', 'injection', 'security'], aliases: ['プロンプトインジェクション', 'プロンプト作成', 'テンプレート'], caution: 'プロンプトインジェクションの完全な防御ではない。ツールの権限最小化、出力検証、人手承認と併用すること。' },
  { name: 'tokenBudget', title: 'トークン概算と履歴トリミング', group: 'ai', purpose: 'トークン数の概算、会話履歴の予算内トリミング、長文の中央省略。', tags: ['token', 'context', 'llm'], aliases: ['トークン数', 'コンテキスト長', '履歴削減'], caution: '概算は誤差が大きい。厳密な数が必要な場合は API の token counting を使うこと。' },
  { name: 'chunkText', title: 'RAG 用テキスト分割（日本語対応）', group: 'ai', purpose: '段落・文末（。！？）を尊重し、上限文字数とオーバーラップを守るテキスト分割。', tags: ['rag', 'chunk', 'text'], aliases: ['チャンク分割', 'テキスト分割', '文書分割', '埋め込み前処理'], caution: '文字数基準でありトークン数ではない。表・コード・見出し構造の保持は行わない（Markdown 見出し単位の分割等が必要な場合は前処理で行う）。' },
  { name: 'vectorSearch', title: 'ベクトル検索（コサイン類似度・MMR）', group: 'ai', purpose: 'インメモリのベクトルストア。コサイン類似度の Top-K、メタデータ絞り込み、MMR による多様化。', tags: ['vector', 'embedding', 'rag', 'search'], aliases: ['埋め込み検索', 'セマンティック検索', '類似検索'], caution: '全件走査のため数万件程度まで。大規模は pgvector / 専用 DB を使う。テナント分離には必ず filter を指定する。' },
  { name: 'rag', title: 'RAG 回答生成と引用検証', group: 'ai', purpose: '資料つきプロンプトの構築と、回答中の引用番号の検証（grounded 判定）。検索・生成は注入式。', tags: ['rag', 'citation', 'llm'], aliases: ['検索拡張生成', '社内FAQ', 'ドキュメント検索', '引用'], extra: ['promptTemplate', 'claudeClient'], caution: '引用番号の存在確認のみで、回答内容の正しさは保証しない。重要な用途では人手確認・評価データでの測定を行う。' },
  { name: 'llmCost', title: 'LLM 費用計算と予算管理', group: 'ai', purpose: 'トークン使用量から費用を計算し、キー別・全体の予算超過を検知する。', tags: ['cost', 'budget', 'llm'], aliases: ['AI利用料', 'コスト管理', '予算上限'], caution: '単価は変更されるため必ず最新の料金表を自分で設定する（固定値は持たない）。メモリ集計のため複数台構成では DB 等へ永続化する。' },
  { name: 'llmCache', title: 'LLM 呼び出しキャッシュ', group: 'ai', purpose: 'リクエストの正規化ハッシュによる結果キャッシュと、同時実行の統合（TTL・LRU）。', tags: ['cache', 'llm', 'dedupe'], aliases: ['AIキャッシュ', 'API節約'], extra: ['claudeClient'], caution: 'リクエストにテナント ID／ユーザー ID を含めて他者の回答を返さないこと。温度が高い生成や最新情報が必要な用途には不向き。' },
  { name: 'piiMask', title: '個人情報マスキング（LLM 送信前）', group: 'ai', purpose: 'メール・電話・カード（Luhn）・マイナンバー（検査用数字）をプレースホルダーへ置換し、応答で復元する。', tags: ['pii', 'privacy', 'masking'], aliases: ['個人情報保護', 'マスキング', '匿名化'], caution: '氏名・住所などの自由記述の個人情報は検出できない。機密性の高い情報はそもそも送らない設計を優先し、完全な匿名化の保証としては使わない。' },
  { name: 'conversation', title: '会話履歴の正規化（Messages API 用）', group: 'ai', purpose: '空メッセージ除去・同ロール結合・user 始まりに整え、API の 400 エラーを避ける。', tags: ['conversation', 'messages', 'llm'], aliases: ['チャット履歴', '会話履歴'], caution: 'テキストのみ対象（画像やツールブロックを含む履歴は対象外）。' },
  { name: 'llmEval', title: 'LLM 評価ハーネス（品質退行の検知）', group: 'ai', purpose: 'テストケース×チェック関数を並列実行して合否と合格率を集計する。CI での品質ゲート用。', tags: ['eval', 'test', 'llm'], aliases: ['プロンプト評価', 'AIテスト', '回帰テスト'], caution: '文字列ベースの簡易チェックのみ。意味的な正しさの評価（LLM-as-judge）は別途必要。' },
];

const GROUP_LABEL: Record<Spec['group'], string> = { auth: '認証・セキュリティ', payment: '金額・決済', japan: '日本向け', data: 'データ・API', infra: 'インフラ', integration: '外部連携', ai: '生成AI' };
const dir = join(projectRoot, 'scripts/catalog/biz-library');
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Map(existing.map((s) => [String(s.source?.path ?? ''), s]));
const importDeps = (imports: string[]) =>
  [...new Set(imports.filter((x) => !x.startsWith('.')).map((x) => (x.startsWith('node:') ? x.slice(5).split('/')[0]! : x.startsWith('@') ? x.split('/').slice(0, 2).join('/') : x.split('/')[0]!)))].map((name) => ({ name, range: null as string | null, kind: 'builtin' as const, notes: '標準ライブラリ。' }));

const now = new Date().toISOString();
let added = 0, updated = 0;
for (const s of SPECS) {
  const ext = s.ext ?? 'ts';
  const lang = ext === 'js' ? 'javascript' : 'typescript';
  const rel = `scripts/catalog/biz-library/${s.name}.${ext}`;
  const prev = bySource.get(rel);
  const read = async (f: string) => (await readFile(join(dir, f), 'utf8')).replace(/\r\n/g, '\n');
  const impl = { name: `${s.name}.${ext}`, language: lang, code: await read(`${s.name}.${ext}`), role: 'implementation' as const };
  const extras = await Promise.all((s.extra ?? []).map(async (n) => ({ name: `${n}.ts`, language: lang, code: await read(`${n}.ts`), role: 'implementation' as const })));
  const exampleName = `example.${ext}`;
  const example = { name: exampleName, language: lang, code: await read(`${s.name}.example.${ext}`), role: 'example' as const };
  const analyzed = analyzeFiles([impl, ...extras]);
  const node = s.runtime === 'node';
  const isGas = s.tech?.[0] === 'Google Apps Script';
  const snippet = normalizeSnippet({
    schemaVersion: 2, id: prev?.id ?? randomUUID(), title: s.title,
    description: [
      s.purpose,
      `前提・注意: ${s.caution}`,
      isGas ? '動作環境: Google Apps Script（V8）。外部ライブラリ不要。' : node ? '動作環境: Node.js 20 以上（node:crypto を使用）。外部ライブラリ不要。' : '動作環境: Node.js 20 以上 / Cloudflare Workers / Deno / ブラウザ（Web 標準 API のみ使用）。外部ライブラリ不要。',
      `検証: 単体テスト（tests/biz-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。外部サービスへの実接続は未検証。`,
      '出典: 本リポジトリで作成（scripts/catalog/biz-library）。',
    ].join('\n'),
    technologies: s.tech ?? ['TypeScript'], category: 'Utilities', tags: [...(isGas ? ['javascript', 'gas'] : ['typescript']), GROUP_LABEL[s.group], ...s.tags, 'authored'],
    files: [impl, ...extras, example], favorite: prev?.favorite ?? false, createdAt: prev?.createdAt ?? now, updatedAt: now, revision: prev ? prev.revision + 1 : 1,
    reuse: {
      status: 'ready', purpose: s.purpose, useCases: [`${s.title}が必要な案件の実装で。`, s.purpose],
      notFor: ['実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え', '法令・税務・セキュリティの最終判断（利用先で確認する）'],
      aliases: [s.name, GROUP_LABEL[s.group], ...s.aliases, ...s.tags], runtime: s.runtime ?? 'universal', ssr: 'compatible', dependencies: importDeps(analyzed.imports),
      requirements: [isGas ? 'Google Apps Script プロジェクトへ貼り付ける。' : node ? 'Node.js 20 以上。' : 'Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。'],
      exports: analyzed.exports, exampleFiles: [exampleName],
      steps: ['対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。', `実装ファイル ${[impl, ...extras].map((f) => f.name).join('、')} を同じフォルダへ配置し、import パスを調整する。`, `${exampleName} を参考に呼び出しを組み込む。`, '前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。'],
      adaptations: ['配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。', 'ログ出力・環境変数の取得方法を対象環境に合わせる。'],
      invariants: ['セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。', '入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。'],
      limitations: [s.caution, '外部サービスとの実接続・負荷条件は利用先で確認する。'],
      checks: ['対象プロジェクトの型チェック・ビルドを実行する。', '使用例（' + exampleName + '）の入出力を確認する。', '本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。'],
    },
    source: { path: rel, commit: null, sha256: createHash('sha256').update([impl, ...extras].map((f) => f.code).join('\n')).digest('hex'), modified: false },
    provenance: [impl, ...extras].map((f) => ({ file: f.name, path: `scripts/catalog/biz-library/${f.name}`, commit: null, note: '本リポジトリで作成。' })),
  });
  if (prev && JSON.stringify(prev.files) === JSON.stringify(snippet.files) && prev.description === snippet.description && JSON.stringify(prev.reuse.exports) === JSON.stringify(snippet.reuse.exports)) continue;
  await store.write(snippet);
  if (prev) updated++;
  else added++;
}
console.log(`updated ${updated}, registered ${added} business/AI snippets`);
