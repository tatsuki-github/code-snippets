/**
 * Register the authored scaffold snippets (scripts/catalog/scaffold-library/*): backend skeleton (Web-standard Request/Response),
 * SQL schemas, infra configs (GitHub Actions / Docker / Wrangler), test kits and delivery documents.
 * Idempotent by source.path. Usage: tsx scripts/catalog/register-scaffold-library.ts
 */
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { CatalogStore, projectRoot } from "../../backend/src/catalog/store";
import { analyzeFiles } from "../../backend/src/catalog/analyze";
import { normalizeSnippet } from "../../shared/snippet";
import { keepVerification, sameAuthored } from "./authored";

type Dep = {
  name: string;
  kind: "runtime" | "peer" | "builtin";
  notes: string;
};
type Spec = {
  main: string;
  example: string;
  extra?: string[];
  title: string;
  purpose: string;
  area: "バックエンド" | "SQL" | "インフラ" | "テスト" | "納品・案件運営";
  tech: string[];
  category: "Utilities" | "Config";
  tags: string[];
  aliases: string[];
  caution: string;
  verified: string;
  runtime?: "node" | "universal" | "unknown";
  deps?: Dep[];
  place?: string;
};
const TESTED =
  "単体テスト（tests/scaffold-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。";
const WEB =
  "Web 標準 API のみ使用（Node.js 20 以上 / Cloudflare Workers / Deno / Bun）。外部ライブラリ不要。";
const SPECS: Spec[] = [
  // --- バックエンド雛形（Web 標準 Request/Response）
  {
    main: "httpApp.ts",
    example: "httpApp.example.ts",
    title:
      "HTTP API の最小フレームワーク（ルーティング・ミドルウェア・エラー処理）",
    purpose:
      "Request/Response だけで動くルーター + ミドルウェア + 統一エラー形式。Workers / Node / Deno / Bun で共通。",
    area: "バックエンド",
    tech: ["TypeScript"],
    category: "Utilities",
    tags: ["api", "router", "middleware", "workers", "hono-like"],
    aliases: [
      "APIサーバー",
      "REST API",
      "ルーティング",
      "Cloudflare Workers",
      "バックエンド雛形",
    ],
    caution:
      "機能は最小限（ワイルドカード・ネストルーターは無し）。大規模化する場合は Hono / Fastify などへ移行する前提のインターフェースにしてある。",
    verified: TESTED,
    runtime: "universal",
  },
  {
    main: "middleware.ts",
    example: "middleware.example.ts",
    extra: ["httpApp.ts"],
    title:
      "API ミドルウェア集（リクエストID・CORS・レート制限・セキュリティヘッダー・Bearer 認証）",
    purpose:
      "requestId / securityHeaders / cors(一覧または判定関数) / bodyLimit / rateLimit / bearerAuth / accessLog / onPath(特定のパス配下だけに適用)。",
    area: "バックエンド",
    tech: ["TypeScript"],
    category: "Utilities",
    tags: ["middleware", "cors", "rate-limit", "security-headers"],
    aliases: [
      "CORS",
      "レート制限",
      "セキュリティヘッダー",
      "アクセスログ",
      "API保護",
    ],
    caution:
      "レート制限はメモリ内の固定窓（複数台構成では Redis / Durable Objects / API Gateway で行う）。X-Forwarded-For は信頼できるプロキシ経由でのみ使うこと。",
    verified: TESTED,
    runtime: "universal",
  },
  {
    main: "validateInput.ts",
    example: "validateInput.example.ts",
    extra: ["httpApp.ts"],
    title: "入力検証（型推論つきスキーマ・422 エラー）",
    purpose:
      "JSON ボディ／クエリを型付きで検証し、未定義キーを捨てる（マスアサインメント対策）。項目別のエラーを 422 で返す。種類によって形が違う項目（discriminated）と、実在する日付（date）・時差つきの日時（dateTime）にも対応。",
    area: "バックエンド",
    tech: ["TypeScript"],
    category: "Utilities",
    tags: ["validation", "schema", "zod-like"],
    aliases: [
      "バリデーション",
      "入力チェック",
      "マスアサインメント対策",
      "スキーマ検証",
    ],
    caution:
      "Zod が使える案件では Zod を優先してよい（同じ考え方の最小実装）。ネストの深さ・配列の件数に上限を設けている。",
    verified: TESTED,
    runtime: "universal",
  },
  {
    main: "crudResource.ts",
    example: "crudResource.example.ts",
    extra: ["httpApp.ts", "validateInput.ts"],
    title: "CRUD API 一式（ページング・並び替え・楽観ロック・認可フック）",
    purpose:
      "1 リソース分の一覧・取得・作成・更新・削除 API を登録する。version による楽観ロック（409）、ページング、許可リスト方式のソート、認可フック付き。",
    area: "バックエンド",
    tech: ["TypeScript"],
    category: "Utilities",
    tags: ["crud", "rest", "optimistic-lock", "pagination"],
    aliases: ["CRUD", "管理画面API", "REST", "一覧API", "楽観ロック"],
    caution:
      "Repository を DB 実装（ORM / SQL）に差し替えて使う。メモリ実装はテスト用。DB の一意制約・外部キー違反は Repository 内で HttpError(409) に変換する（そのままでは 500）。filter は完全一致のみ（部分一致検索は Repository 側で追加）。テナント分離は Repository 側のクエリ条件で必ず担保すること。",
    verified: TESTED + "同時更新で片方だけ成功することも確認。",
    runtime: "universal",
  },
  {
    main: "authApi.ts",
    example: "authApi.example.ts",
    extra: ["httpApp.ts", "validateInput.ts", "jwt.ts", "passwordHash.ts"],
    title: "認証 API（登録・ログイン・本人情報・ロール確認）",
    purpose:
      "メール+パスワードの登録/ログイン、短命 JWT、ログイン試行のロック、ユーザー不在でも同じ応答・同程度の処理時間、ロール確認ミドルウェア。",
    area: "バックエンド",
    tech: ["TypeScript"],
    category: "Utilities",
    tags: ["auth", "login", "jwt", "api"],
    aliases: ["ログインAPI", "会員登録API", "認証基盤", "JWT認証"],
    caution:
      "パスワードハッシュに node:crypto（scrypt）を使うため Node.js 向け（Workers では jwt のみ流用し、ハッシュは別実装にする）。リフレッシュトークン・メール確認・パスワードリセットは含まない（biz-library の passwordReset を併用）。ロックはメモリ内のため複数台構成では共有ストアが必要。",
    verified: TESTED,
    runtime: "node",
  },
  {
    main: "nodeServer.ts",
    example: "nodeServer.example.ts",
    extra: ["httpApp.ts"],
    title:
      "Node.js で fetch ハンドラーを動かすサーバー（グレースフルシャットダウン）",
    purpose:
      "app.fetch を node:http で配信する。ボディ上限・Set-Cookie 複数・ストリーミング・SIGTERM での停止待ち。",
    area: "バックエンド",
    tech: ["TypeScript"],
    category: "Utilities",
    tags: ["node", "server", "graceful-shutdown", "docker"],
    aliases: ["Nodeサーバー", "グレースフルシャットダウン", "コンテナ起動"],
    caution:
      "HTTP/2・WebSocket は未対応。リバースプロキシ配下では trustProxy を指定し、X-Forwarded-* を信頼できる経路に限定する。",
    verified: TESTED + "実際に listen して応答を確認。",
    runtime: "node",
    deps: [
      { name: "http", kind: "builtin", notes: "標準ライブラリ。" },
      {
        name: "stream",
        kind: "builtin",
        notes: "応答のバックプレッシャーと切断を処理する。",
      },
    ],
  },
  {
    main: "staticFiles.ts",
    example: "staticFiles.example.ts",
    extra: ["httpApp.ts"],
    title: "静的ファイル配信（SPA フォールバック・トラバーサル対策）",
    purpose:
      "ビルド済みフロントを配信するミドルウェア。未知の画面パスは index.html へ、拡張子付きの未存在ファイルは 404、ハッシュ付き assets は長期キャッシュ。",
    area: "バックエンド",
    tech: ["TypeScript"],
    category: "Utilities",
    tags: ["static", "spa", "server", "docker"],
    aliases: [
      "静的配信",
      "SPA配信",
      "フロント配信",
      "index.html フォールバック",
    ],
    caution:
      "Node.js のファイルシステム（node:fs）を使う。大容量ファイル・Range リクエスト・圧縮配信（gzip/br）は未対応（CDN / リバースプロキシで行う）。",
    verified: TESTED + "実コンテナ（ダミー案件）で SPA 表示を確認。",
    runtime: "node",
    deps: [
      { name: "fs", kind: "builtin", notes: "標準ライブラリ。" },
      { name: "path", kind: "builtin", notes: "標準ライブラリ。" },
    ],
  },
  {
    main: "sqliteDb.ts",
    example: "sqliteDb.example.ts",
    title:
      "SQLite（node:sqlite）の接続・トランザクション・監査用操作者・Webhook 1回処理",
    purpose:
      "WAL・外部キー・ロック待ちの設定、BEGIN IMMEDIATE のトランザクション、監査ログ用の操作者設定（withActor）、Webhook など重複して届くイベントを 1 回だけ処理する processOnce。",
    area: "バックエンド",
    tech: ["TypeScript", "SQLite"],
    category: "Utilities",
    tags: ["sqlite", "transaction", "webhook", "idempotency", "audit"],
    aliases: [
      "トランザクション",
      "node:sqlite",
      "Webhook冪等",
      "二重処理防止",
      "監査ログ操作者",
    ],
    caution:
      "Node.js 22.13 以上の node:sqlite（実験的機能）。関数に渡す処理は同期のみ（await を挟むと他のリクエストが割り込む）。外部 API 呼び出しはコミット後に行う。複数台構成では PostgreSQL 等へ置き換える。",
    verified:
      "統合テスト（ダミー案件 salon-booking）と tests/scaffold-booking.test.ts で、ロールバック・重複イベントの無視・失敗時の再処理を確認済み。",
    runtime: "node",
    deps: [
      {
        name: "sqlite",
        kind: "builtin",
        notes: "node:sqlite（Node.js 22.13 以上）。",
      },
    ],
  },
  {
    main: "sqliteRepository.ts",
    example: "sqliteRepository.example.ts",
    extra: ["crudResource.ts", "httpApp.ts", "validateInput.ts", "sqliteDb.ts"],
    title: "SQLite 用の汎用 Repository（CRUD API 一式と組み合わせる）",
    purpose:
      "エンティティのキーと列名の対応を宣言するだけで、一覧（ページング・並び替え・部分一致検索）・取得・作成・更新（楽観ロック）・削除を実装する。制約違反は 409 に変換する。",
    area: "バックエンド",
    tech: ["TypeScript", "SQLite"],
    category: "Utilities",
    tags: ["sqlite", "repository", "crud", "optimistic-lock"],
    aliases: [
      "Repository",
      "SQLite CRUD",
      "テーブル定義からAPI",
      "データアクセス",
    ],
    caution:
      "id は INTEGER PRIMARY KEY、version は INTEGER 列が前提。列名・テーブル名は固定の識別子のみ（入力値は常にプレースホルダー）。テナント分離が必要なら Repository を包んで条件を足す。結合や集計は専用のクエリを書く。",
    verified:
      "統合テスト（ダミー案件 salon-booking）と tests/scaffold-booking.test.ts で、LIKE のワイルドカード無効化・楽観ロック・一意制約の 409 を確認済み。",
    runtime: "node",
    deps: [
      {
        name: "sqlite",
        kind: "builtin",
        notes: "node:sqlite（Node.js 22.13 以上）。",
      },
    ],
  },
  {
    main: "sqliteUserStore.ts",
    example: "sqliteUserStore.example.ts",
    extra: [
      "authApi.ts",
      "httpApp.ts",
      "validateInput.ts",
      "jwt.ts",
      "passwordHash.ts",
      "sqliteDb.ts",
    ],
    title:
      "SQLite 用の UserStore（認証 API とロール付与・テナント所属を同一トランザクションで）",
    purpose:
      "authApi の UserStore を rbac_schema.sql に対して実装する。作成とロール付与を 1 トランザクションにし、onCreate で案件固有の追加処理（テナント所属など）も同じトランザクションに入れる。",
    area: "バックエンド",
    tech: ["TypeScript", "SQLite"],
    category: "Utilities",
    tags: ["sqlite", "auth", "user-store", "rbac"],
    aliases: ["ユーザー保存", "UserStore", "ログインユーザーDB", "ロール付与"],
    caution:
      "rbac_schema.sql（users / roles / user_roles）が前提。roles に無いロール名は例外にする（黙って無権限のユーザーを作らない）。メールの重複は例外ではなく戻り値 email_taken で返す点に注意（外側のトランザクションの中で呼ぶ場合は、email_taken のときに自分で例外を投げて全体を取り消す。投げないと、同じトランザクションで作った組織などの行だけが残る）。複数ロールの優先順は rolePriority で指定する。",
    verified:
      "統合テスト（ダミー案件 knowledge-chat）と tests/scaffold-sqlite-users.test.ts で、ロール優先・重複メール・未知のロール・onCreate の取り消しを確認済み。",
    runtime: "node",
  },
  {
    main: "documentNumber.ts",
    example: "documentNumber.example.ts",
    extra: ["sqliteDb.ts"],
    title:
      "書類番号の採番（請求書・注文番号。欠番なし・月/年ごとの振り直し・JST）",
    purpose:
      "INV-202611-0001 形式の番号をカウンター表の 1 文アップサート（RETURNING）で採番する。同時採番でも重複せず、登録と同じトランザクションで取り消せば番号も戻る。月・年ごとに 1 から振り直し、年月は JST で判定する。",
    area: "バックエンド",
    tech: ["TypeScript", "SQLite"],
    category: "Utilities",
    tags: ["sqlite", "invoice", "sequence", "numbering"],
    aliases: ["請求書番号", "連番", "採番", "注文番号", "欠番"],
    caution:
      "連番の欠番を出さないため、採番は書類を登録するのと同じトランザクションで行う（別の接続・別のトランザクションで先に採番しない）。複数台構成で別々の SQLite を使うと番号が衝突するので、DB は 1 つに集約する。PostgreSQL では同じ文（INSERT ... ON CONFLICT ... RETURNING）がそのまま使える。",
    verified:
      "統合テスト（ダミー案件 b2b-market）と tests/scaffold-document-number.test.ts で、同時採番・ロールバック時の巻き戻し・JST の月またぎを確認済み。",
    runtime: "node",
  },
  {
    main: "sqliteIdempotency.ts",
    example: "sqliteIdempotency.example.ts",
    extra: ["sqliteDb.ts"],
    title: "冪等性キーの SQLite 版（再起動をまたいで二重実行を防ぐ）",
    purpose:
      "Idempotency-Key を SQLite に保存し、処理の実行と結果の記録を同じトランザクションにする。成功したときだけ記録され、再送には保存済みの結果を返す。注文・決済向け。",
    area: "バックエンド",
    tech: ["TypeScript", "SQLite"],
    category: "Utilities",
    tags: ["sqlite", "idempotency", "order", "payment"],
    aliases: ["二重注文防止", "二重送信防止", "Idempotency-Key", "再送対策"],
    caution:
      "処理は同期関数で書く（node:sqlite は同期）。中で transaction() を使ってよい（入れ子は SAVEPOINT）。結果は JSON で表せる値にする。scope には利用者 ID を渡す。外部 API の呼び出しのような取り消せない副作用は、この仕組みだけでは二重実行を防げない（先に記録する設計が別途必要）。定期的に purgeExpired を呼ぶ。",
    verified:
      "統合テスト（ダミー案件 b2b-market）と tests/scaffold-sqlite-idempotency.test.ts で、失敗時の巻き戻し・入れ子の transaction・内容違いの拒否・期限切れを確認済み。",
    runtime: "node",
  },
  {
    main: "eventStore.ts",
    example: "eventStore.example.ts",
    extra: ["sqliteDb.ts"],
    title:
      "イベントソーシングの保存層（追記専用・楽観的同時実行・冪等・プロジェクション）",
    purpose:
      "状態を更新せず「起きたこと」を追記専用で保存する SQLite の保存層。読んだ版を指定した追記（衝突は ConcurrencyError）、冪等キーでの再送対策、スナップショット、チェックポイントと同一トランザクションで参照用の表を更新するプロジェクション（再構築つき）。",
    area: "バックエンド",
    tech: ["TypeScript", "SQLite"],
    category: "Utilities",
    tags: ["event-sourcing", "cqrs", "sqlite", "projection", "audit"],
    aliases: [
      "イベントソーシング",
      "CQRS",
      "イベントストア",
      "追記専用",
      "監査証跡",
      "リードモデル",
    ],
    caution:
      "イベントの形（data の構造）を後から変える場合は、読み込み時に古い形を新しい形へ変換する（アップキャスト）層を reducer の前に置く。イベントは削除できないため、個人情報は data に直接入れず別の表の参照にするか暗号化する（消去要求に備える）。SQLite の単一ライターを前提とし、複数台に分ける場合は PostgreSQL 等で同じ設計（版の一意制約）にする。プロジェクションの handler は同じ入力に同じ結果を返す関数にする。",
    verified:
      "統合テスト（ダミー案件 invoice-inbox）と tests/scaffold-event-store.test.ts で、衝突・冪等な追記・追記専用のトリガー・スナップショットの同値性・プロジェクションの二重反映なし/再構築を確認済み。",
    runtime: "node",
  },
  {
    main: "bookingSlots.ts",
    example: "bookingSlots.example.ts",
    title: "予約枠の計算（営業時間・刻み・所要時間・同時対応数・JST）",
    purpose:
      "営業時間・刻み・メニューの所要時間と後片付け時間・同時対応数・既存予約・受付締切から空き枠を返す純粋関数と、JST（+09:00）の日付/時刻の変換。",
    area: "バックエンド",
    tech: ["TypeScript"],
    category: "Utilities",
    tags: ["booking", "reservation", "slots", "jst", "date"],
    aliases: ["予約システム", "空き枠", "予約枠", "タイムゾーン", "JST変換"],
    caution:
      "日本（夏時間なし）専用。休業日・祝日の判定と、予約の確定時の再確認（トランザクション内で再計算する）は呼び出し側で行う。日をまたぐ営業時間は未対応。",
    verified:
      "tests/scaffold-booking.test.ts で、境界（閉店ぎりぎり・後片付け込みの重なり・受付締切・存在しない日付）を確認済み。",
    runtime: "universal",
  },
  {
    main: "workHours.ts",
    example: "workHours.example.ts",
    extra: ["bookingSlots.ts"],
    title:
      "労働時間の集計（休憩・深夜・法定外残業・週40時間・法定休日・締め日）",
    purpose:
      "打刻列から勤務を組み立て、日ごとの労働時間・休憩・深夜（22時〜5時）・法定外残業・法定休日労働を計算し、週40時間・月60時間超を加えて期間集計する。締め日の期間計算、打刻漏れ・順序の乱れの検出付き。",
    area: "バックエンド",
    tech: ["TypeScript"],
    category: "Utilities",
    tags: ["attendance", "kintai", "overtime", "payroll", "japan"],
    aliases: [
      "勤怠",
      "勤怠管理",
      "残業計算",
      "労働時間",
      "深夜割増",
      "タイムカード",
      "打刻",
    ],
    caution:
      "労働基準法の一般的な考え方（1日8時間・週40時間・休憩45/60分・深夜22〜5時・法定休日）による計算で、法令適合や給与計算の正しさを保証するものではない（法定休日の暦日またぎ、変形労働時間制、みなし労働、フレックス、管理監督者は未対応）。丸め（roundUnitMin）は労働者に不利になり得るので、既定は丸めなし。最終的な賃金計算は社労士・給与担当の確認を受ける。日本（JST 固定）専用。",
    verified:
      "tests/scaffold-workhours.test.ts で、日またぎ・深夜帯の休憩・法定休日・週40時間と日の残業の二重計上防止・60時間超・締め日（20日/末日/年またぎ）・打刻漏れの扱いを確認済み。",
    runtime: "universal",
  },
  // --- SQL
  {
    main: "rbac_schema.sql",
    example: "rbac_schema.example.sql",
    title: "ユーザー・ロール・権限・セッションのスキーマ（SQL）",
    purpose:
      "RBAC 用の users / roles / permissions / sessions と、論理削除に対応した部分ユニークインデックス、実効権限ビュー。",
    area: "SQL",
    tech: ["SQL"],
    category: "Utilities",
    tags: ["sql", "rbac", "schema", "sqlite", "postgres"],
    aliases: ["権限テーブル", "ユーザーテーブル設計", "ロール設計"],
    caution:
      "SQLite で実行確認。PostgreSQL へは末尾の移植メモ（IDENTITY・TIMESTAMPTZ・正規表現・citext）に従って変更する。",
    verified:
      "SQLite（node:sqlite）で制約・外部キー・ビュー・論理削除の挙動を実行して確認済み。PostgreSQL では未実行。",
    runtime: "unknown",
  },
  {
    main: "audit_log.sql",
    example: "audit_log.example.sql",
    title: "監査ログ（トリガーによる変更履歴・追記専用）",
    purpose:
      "業務テーブルの insert / update / delete を変更前後の JSON と操作者つきで自動記録し、監査ログの更新・削除をトリガーで禁止する（DB 管理者によるトリガー除去・書き換えは検知できない。検知が要る用途は hashChain と併用する）。",
    area: "SQL",
    tech: ["SQL"],
    category: "Utilities",
    tags: ["sql", "audit", "trigger", "sqlite", "postgres"],
    aliases: ["変更履歴", "監査ログ", "操作履歴", "トリガー"],
    caution:
      "トリガーは DB 管理者が外せるため、「改ざんを防ぐ」ものではなく通常操作での誤更新を防ぐもの。監査・証跡が目的で改ざんの「検知」が要るなら、ハッシュチェーンと外部アンカー（hashChain スニペット）を併用する。SQLite で実行確認。PostgreSQL は 1 つのトリガー関数 + to_jsonb で共通化できる（移植メモ参照）。対象テーブルごとにトリガー 3 つが必要。",
    verified:
      "SQLite（node:sqlite）で記録内容・追記専用・ロールバックを実行して確認済み。PostgreSQL では未実行。",
    runtime: "unknown",
  },
  {
    main: "optimistic_lock.sql",
    example: "optimistic_lock.example.sql",
    title: "楽観ロック（version 列と更新パターン）",
    purpose:
      "同時更新による後勝ち上書きを防ぐ version 列、更新パターン（RETURNING で競合検知）、version の飛ばしを検出するガード。",
    area: "SQL",
    tech: ["SQL"],
    category: "Utilities",
    tags: ["sql", "concurrency", "optimistic-lock"],
    aliases: ["同時更新", "排他制御", "競合検知", "version列"],
    caution:
      "アプリ側は 0 行更新を 409 として扱い、最新を再取得させる。PostgreSQL でもそのまま使える。",
    verified:
      "SQLite（node:sqlite）で競合時に 0 行になること・ガードを実行して確認済み。",
    runtime: "unknown",
  },
  {
    main: "billing_schema.sql",
    example: "billing_schema.example.sql",
    title: "請求・サブスクリプションのスキーマ（SQL）",
    purpose:
      "顧客・プラン・サブスク・請求書・明細・決済イベント。有効サブスクは顧客あたり 1 つ、決済 Webhook の冪等処理、税率別集計ビュー。",
    area: "SQL",
    tech: ["SQL"],
    category: "Utilities",
    tags: ["sql", "billing", "subscription", "invoice", "sqlite", "postgres"],
    aliases: ["請求テーブル", "サブスクDB設計", "決済イベント", "インボイスDB"],
    caution:
      "金額は最小通貨単位の整数。税額の端数処理方法（切り捨て等）は取引条件に合わせる。PostgreSQL へは移植メモ参照。",
    verified:
      "SQLite（node:sqlite）で制約・一意性・冪等挿入・集計を実行して確認済み。ダミー案件（請求書管理）の本体スキーマとして通し検証済み。PostgreSQL では未実行。",
    runtime: "unknown",
  },
  {
    main: "reporting_queries.sql",
    example: "reporting_queries.example.sql",
    title: "売上集計クエリ集（ウィンドウ関数）",
    purpose:
      "月次売上と前月比・累計・月別上位N・顧客ごとの最新1件・リピーター抽出。",
    area: "SQL",
    tech: ["SQL"],
    category: "Utilities",
    tags: ["sql", "report", "window-function", "analytics"],
    aliases: ["売上集計", "レポートSQL", "ランキング", "前月比"],
    caution:
      "sales テーブルの列名に合わせて修正する。PostgreSQL では substr(sold_at,1,7) を to_char(date,'YYYY-MM') に置き換えると型が扱いやすい。",
    verified:
      "SQLite（node:sqlite）でサンプルデータの期待値と一致することを実行して確認済み。",
    runtime: "unknown",
  },
  // --- インフラ
  {
    main: "ci-node.yml",
    example: "ci-node.example.md",
    title: "GitHub Actions: Node.js の CI（lint・型・テスト・ビルド）",
    purpose:
      "push / PR で lint・型検査・テスト・ビルドを Node 20/22 で実行する。権限は読み取りのみ・並行実行の制御・タイムアウト付き。",
    area: "インフラ",
    tech: ["GitHub Actions"],
    category: "Config",
    tags: ["ci", "github-actions", "node"],
    aliases: ["CI", "自動テスト", "GitHub Actions", "ワークフロー"],
    caution:
      "package.json のスクリプト名に合わせる。実際の GitHub 上での実行は未確認（YAML 構造と安全設定は静的に検証）。",
    verified:
      "YAML 構造・権限・タイムアウト・アクションのバージョン固定を静的テストで確認済み。GitHub 上での実行は未確認。",
    place: ".github/workflows/ci.yml",
  },
  {
    main: "deploy-cloudflare.yml",
    example: "deploy-cloudflare.example.md",
    title: "GitHub Actions: Cloudflare Pages へのデプロイ（本番/プレビュー）",
    purpose:
      "main へ push で本番、PR でプレビューへデプロイ。フォーク PR は除外し、ブランチ名は環境変数経由で渡す。",
    area: "インフラ",
    tech: ["GitHub Actions", "Cloudflare"],
    category: "Config",
    tags: ["deploy", "cloudflare", "github-actions"],
    aliases: ["デプロイ", "Cloudflare Pages", "自動デプロイ", "プレビュー環境"],
    caution:
      "API トークンは Pages 編集のみのスコープに絞る。実際のデプロイは未確認（構造と安全設定を静的に検証）。",
    verified:
      "YAML 構造・フォーク除外・コマンドインジェクション対策を静的テストで確認済み。実デプロイは未確認。",
    place: ".github/workflows/deploy.yml",
  },
  {
    main: "dependabot.yml",
    example: "dependabot.example.md",
    title: "Dependabot 設定（npm・Actions・Docker を週次更新）",
    purpose:
      "依存関係の更新 PR を週次で自動作成し、マイナー/パッチをまとめる。",
    area: "インフラ",
    tech: ["GitHub Actions"],
    category: "Config",
    tags: ["dependabot", "dependencies", "security"],
    aliases: ["依存更新", "自動アップデート", "Dependabot"],
    caution:
      "使わないエコシステムは削除する。更新 PR は CI が通ることを確認してからマージする。",
    verified: "YAML 構造を静的テストで確認済み。",
    place: ".github/dependabot.yml",
  },
  {
    main: "docker-publish.yml",
    example: "docker-publish.example.md",
    title: "GitHub Actions: GHCR へ Docker イメージを公開",
    purpose:
      "タグ(v*)の push でビルドして GHCR へ公開。最小権限・メタデータタグ・ビルドキャッシュ。",
    area: "インフラ",
    tech: ["GitHub Actions", "Docker"],
    category: "Config",
    tags: ["docker", "ghcr", "release", "github-actions"],
    aliases: ["Dockerイメージ公開", "コンテナレジストリ", "リリース自動化"],
    caution:
      "file: を実際の Dockerfile 名に合わせる。実際の公開は未確認（構造と権限を静的に検証）。",
    verified:
      "YAML 構造・権限・認証方式を静的テストで確認済み。実公開は未確認。",
    place: ".github/workflows/docker-publish.yml",
  },
  {
    main: "Dockerfile.node",
    example: "Dockerfile.node.example.md",
    title: "Dockerfile（Node.js 本番用・マルチステージ・非 root）",
    purpose:
      "Node.js アプリの本番イメージ。マルチステージ・非 root・tini・ヘルスチェック・本番依存のみ。",
    area: "インフラ",
    tech: ["Docker"],
    category: "Config",
    tags: ["docker", "node", "production"],
    aliases: ["Dockerfile", "コンテナ", "本番イメージ", "Node Docker"],
    caution:
      "ビルド出力が dist/server.js である前提。.dockerignore を必ず用意する。ベースイメージはダイジェスト固定を推奨。",
    verified:
      "実際に docker build → 起動 → ヘルスチェック healthy → 非 root(uid 1000) → SIGTERM で即時停止まで確認済み（Node 22-alpine）。",
    place: "Dockerfile",
  },
  {
    main: "Dockerfile.python",
    example: "Dockerfile.python.example.md",
    title: "Dockerfile（Python/FastAPI 本番用・非 root）",
    purpose:
      "Python アプリの本番イメージ。非 root・依存レイヤーのキャッシュ・ヘルスチェック。",
    area: "インフラ",
    tech: ["Docker", "Python"],
    category: "Config",
    tags: ["docker", "python", "fastapi", "production"],
    aliases: ["Dockerfile", "Python Docker", "FastAPI コンテナ"],
    caution:
      "app.main:app と /healthz を用意する前提。requirements.txt はバージョンを固定する。",
    verified:
      "実際に docker build → 起動 → ヘルスチェック healthy → 非 root(uid 10001) まで確認済み（python:3.12-slim + FastAPI）。",
    place: "Dockerfile",
  },
  {
    main: "docker-compose.dev.yml",
    example: "docker-compose.dev.example.md",
    title: "docker-compose（開発用: アプリ + PostgreSQL + Redis）",
    purpose:
      "ヘルスチェックで起動順を保証する開発用構成。DB/Redis はローカルのみ公開、パスワードは環境変数必須。",
    area: "インフラ",
    tech: ["Docker"],
    category: "Config",
    tags: ["docker-compose", "postgres", "redis", "development"],
    aliases: ["開発環境", "docker compose", "PostgreSQL", "Redis"],
    caution:
      "開発専用。本番構成には流用しない（永続化・バックアップ・認証・TLS が別途必要）。",
    verified:
      "docker compose config での検証と、パスワード未設定時のエラーを確認済み。",
    place: "docker-compose.dev.yml",
  },
  {
    main: "wrangler.toml",
    example: "wrangler.example.md",
    title: "wrangler.toml（Cloudflare Workers 設定テンプレート）",
    purpose:
      "Workers の設定雛形。nodejs_compat・ログ有効化・ステージング環境・KV/D1/R2 の例。",
    area: "インフラ",
    tech: ["Cloudflare"],
    category: "Config",
    tags: ["cloudflare", "workers", "wrangler"],
    aliases: ["Cloudflare Workers", "wrangler", "Workers設定"],
    caution:
      "compatibility_date は作成時の日付に更新する。秘密情報は wrangler secret で登録し、このファイルに書かない。",
    verified:
      "TOML として解析できること・必須項目・秘密情報の非含有を静的テストで確認済み。実デプロイは未確認。",
    place: "wrangler.toml",
  },
  // --- テスト
  {
    main: "apiTestKit.ts",
    example: "apiTestKit.example.ts",
    extra: ["httpApp.ts"],
    title: "API テストキット（HTTP サーバー不要のテストクライアント）",
    purpose:
      "app.fetch を直接呼ぶ JSON クライアント。Cookie の引き継ぎ・Bearer トークン・エラー形式の検証ヘルパー。",
    area: "テスト",
    tech: ["TypeScript", "Vitest"],
    category: "Utilities",
    tags: ["testing", "api", "vitest"],
    aliases: ["APIテスト", "結合テスト", "テストクライアント"],
    caution:
      "ネットワーク層（TLS・プロキシ・CORS のブラウザ挙動）は対象外。httpApp 形式の app 向け（fetch メソッドを持つ任意のアプリでも使える）。",
    verified: TESTED,
    runtime: "universal",
  },
  {
    main: "renderWithProviders.tsx",
    example: "renderWithProviders.example.tsx",
    title: "React テスト用ヘルパー（Provider 包み + userEvent）",
    purpose:
      "Testing Library で Provider をまとめて包み、userEvent を併せて返す render ヘルパー。",
    area: "テスト",
    tech: ["React", "TypeScript", "Vitest"],
    category: "Utilities",
    tags: ["testing", "react", "testing-library"],
    aliases: ["Reactテスト", "Testing Library", "コンポーネントテスト"],
    caution:
      "jsdom 環境（// @vitest-environment jsdom）で使う。実ブラウザでの確認は E2E（Playwright）で行う。",
    verified: "jsdom で Provider の入れ子順と userEvent 操作を確認済み。",
    runtime: "unknown",
    deps: [
      { name: "react", kind: "peer", notes: "React 18 以上。" },
      {
        name: "@testing-library/react",
        kind: "runtime",
        notes: "devDependencies に追加する。",
      },
      {
        name: "@testing-library/user-event",
        kind: "runtime",
        notes: "devDependencies に追加する。",
      },
    ],
  },
  {
    main: "playwright.config.ts",
    example: "playwright.example.ts",
    title: "Playwright E2E 設定とログインテスト例",
    purpose:
      "CI で再試行・トレース保存・test.only 検出を行う Playwright 設定と、ログイン/誤パスワード/保護ページの E2E 例。",
    area: "テスト",
    tech: ["Playwright", "TypeScript"],
    category: "Config",
    tags: ["e2e", "playwright", "testing"],
    aliases: [
      "E2Eテスト",
      "ブラウザテスト",
      "Playwright",
      "Playwright E2E 認証 状態 保存",
      "storageState ログイン 再利用",
      "E2E ログイン 済み 状態",
      "playwright ログインテスト",
    ],
    caution:
      "型検査のみ確認（ブラウザを起動した実行は未確認）。npx playwright install でブラウザを取得し、ログイン画面のラベル文言を実際の画面に合わせる。",
    verified: "型検査済み。ブラウザでの実行は未確認。",
    runtime: "node",
    deps: [
      {
        name: "@playwright/test",
        kind: "runtime",
        notes: "devDependencies に追加する。",
      },
    ],
  },
  {
    main: "pytest_template.py",
    example: "pytest_template.example.py",
    title:
      "pytest 共通テンプレート（conftest: 一時DB・時刻固定・外部通信遮断）",
    purpose:
      "テストごとの一時 SQLite、時刻の固定、ユニットテスト中の外部通信の遮断（network マーカーで例外）。",
    area: "テスト",
    tech: ["Python"],
    category: "Utilities",
    tags: ["pytest", "testing", "python"],
    aliases: ["pytest", "conftest", "Pythonテスト"],
    caution:
      "conftest.py としてコピーして使う。frozen_now は time.time を差し替えるため、アプリ側が datetime.now() を直接使う場合は clock を経由する設計にする。",
    verified:
      "pytest 9 で fixture の動作（FK 有効・時刻固定・通信遮断・network マーカー）を実行して確認済み。",
    runtime: "unknown",
  },
  // --- 納品・案件運営（文書）
  {
    main: "security-checklist.md",
    example: "security-checklist.example.md",
    title: "納品前セキュリティチェックリスト",
    purpose:
      "認証・認可・インジェクション・CSRF・秘密情報・アップロード・依存関係・ログ・インフラの 60 項目超の確認表（OWASP 準拠）。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["security", "checklist", "delivery", "owasp"],
    aliases: ["セキュリティチェック", "脆弱性チェック", "納品前確認", "OWASP"],
    caution:
      "網羅を保証するものではない。重要な案件では第三者による脆弱性診断も検討する。",
    verified:
      "節・項目数・主要な脅威（IDOR/SSRF/CSRF/CSP/ReDoS ほか）の網羅を静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "estimate-template.md",
    example: "estimate-template.example.md",
    title: "見積書テンプレート（3点見積もり・バッファ・前提/対象外）",
    purpose:
      "作業項目ごとの 3 点見積もり（期待値の自動検算つき）、不確実性バッファ、前提条件・対象外・変更管理・単価の考え方。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["estimate", "freelance", "template"],
    aliases: ["見積もり", "見積書", "工数見積", "フリーランス", "単価"],
    caution:
      "係数は目安。契約形態（請負/準委任）や税務・社会保険の扱いは自身の状況で確認する（法務・税務の助言ではない）。",
    verified:
      "表の期待値と小計が 3 点見積もりの計算式と一致することをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "meeting-minutes-template.md",
    example: "meeting-minutes-template.example.md",
    title: "議事録テンプレート（決定事項・宿題・未決事項を分けて残す）",
    purpose:
      "会議の基本情報・アジェンダ・決定事項（番号つき）・宿題（担当 1 人と期限）・未決事項・議論の要点・共有方法。決定と宿題が埋もれない書式。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["minutes", "meeting", "template"],
    aliases: [
      "議事録",
      "会議 記録",
      "アクションアイテム",
      "決定事項",
      "宿題 管理",
    ],
    caution: "書式の雛形。会議の録音・個人情報の取り扱いは社内規程に従う。",
    verified: "必須の見出しと表の列が揃っていることをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "incident-report-template.md",
    example: "incident-report-template.example.md",
    title:
      "障害報告書テンプレート（影響・時系列・原因・再発防止を分けて書くポストモーテム）",
    purpose:
      "概要・重大度・影響・時系列・直接の原因と根本原因（なぜなぜ）・うまくいったこと・再発防止策（種類・担当・期限）。非難しない書き方の指針つき。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["incident", "postmortem", "template"],
    aliases: [
      "障害 報告書",
      "ポストモーテム",
      "インシデント レポート",
      "障害 振り返り",
      "ポストモーテム テンプレート",
      "再発防止策",
    ],
    caution:
      "書式の雛形。顧客へ出す版では内部の人名・生ログ・セキュリティ上の詳細を除く。",
    verified: "必須の見出しと表の列が揃っていることをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "change-request-template.md",
    example: "change-request-template.example.md",
    title:
      "変更管理申請書・リリース判定テンプレート（影響・手順・事前確認・切り戻し・承認）",
    purpose:
      "変更の種類（標準・通常・緊急）、影響範囲とリスク、実施手順、事前確認のチェック、切り戻し計画、動作確認、承認と結果。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["change-management", "release", "template"],
    aliases: [
      "変更 管理 申請書",
      "リリース 判定",
      "変更管理",
      "CAB",
      "リリース 承認",
      "切り戻し 計画",
    ],
    caution:
      "書式の雛形。組織の変更管理の規程（ITIL・社内ルール）に合わせて項目を調整する。",
    verified: "必須の見出しと表の列が揃っていることをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "wbs-risk-register-template.md",
    example: "wbs-risk-register-template.example.md",
    title: "WBS・課題管理表・リスク管理表テンプレート（案件の進行管理）",
    purpose:
      "作業の分解（担当・日程・先行作業・進捗）、課題管理表（優先度・期限）、リスク管理表（確率×影響度の点数・予兆・予防策・発生時の対応）。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["wbs", "risk", "project-management", "template"],
    aliases: [
      "WBS 作成",
      "リスク 管理表",
      "課題 管理表",
      "プロジェクト 管理",
      "進捗 管理 表",
      "リスク 点数",
    ],
    caution:
      "書式の雛形。ガントチャートの描画や自動計算は含まない（表計算ソフトやツールへ移して使う）。",
    verified:
      "リスクの点数（確率×影響度）の例が計算式と一致することをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "ringi-request-template.md",
    example: "ringi-request-template.example.md",
    title:
      "稟議書・決裁申請テンプレート（結論先出し・選択肢の比較・費用対効果・決裁ルート）",
    purpose:
      "依頼したいことを 1 つに絞った要点、背景、選択肢の比較（現状維持を含む）、費用と効果と回収期間、リスクと法令の確認、決裁ルート。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["approval", "ringi", "template"],
    aliases: [
      "稟議書",
      "決裁 申請",
      "導入 稟議",
      "承認 申請 書式",
      "稟議 テンプレート",
      "投資 回収 期間",
    ],
    caution: "書式の雛形。決裁の権限・金額の基準は組織の規程に従う。",
    verified: "必須の見出しと表の列が揃っていることをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "terms-of-service-template.md",
    example: "terms-of-service-template.example.md",
    title:
      "利用規約テンプレート（Web サービス向けの骨子：適用・アカウント・料金・禁止事項・権利・免責・変更・管轄）",
    purpose:
      "定義、アカウント管理、料金と解約、禁止事項、コンテンツの権利、サービスの変更と終了、利用停止、免責と責任の制限、規約の変更（定型約款）、準拠法と管轄。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["terms", "legal", "template"],
    aliases: [
      "利用 規約 テンプレート",
      "利用規約",
      "サービス 規約",
      "約款",
      "ToS",
      "規約 作成",
    ],
    caution:
      "骨子であり法的助言ではない。サービスの実態に合わせて書き換え、公開前に弁護士など専門家の確認を受ける。",
    verified:
      "必須の条項と、空欄（○）を埋める旨の注意が入っていることをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "privacy-policy-template.md",
    example: "privacy-policy-template.example.md",
    title:
      "プライバシーポリシーテンプレート（個人情報保護法の記載事項に沿った骨子）",
    purpose:
      "事業者の名称と連絡先、取得する個人情報、利用目的、第三者提供・委託・外国への提供・共同利用、Cookie と解析、安全管理措置、保有期間、本人の権利、改定。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["privacy", "legal", "template"],
    aliases: [
      "プライバシーポリシー",
      "個人情報 取扱 規程",
      "個人情報 保護 方針",
      "Cookie ポリシー",
      "個人情報保護法",
      "利用目的",
    ],
    caution:
      "骨子であり法的助言ではない。実際のデータの取得・送信の実態に合わせ、公開前に専門家の確認を受ける。",
    verified:
      "必須の項目（利用目的・第三者提供・保有期間・本人の権利）が入っていることをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "tokushoho-template.md",
    example: "tokushoho-template.example.md",
    title:
      "特定商取引法に基づく表記テンプレート（通信販売の表示項目と、定期購入・返品の注意）",
    purpose:
      "販売事業者・責任者・所在地・連絡先・価格・必要料金・支払方法と時期・引渡時期・返品の条件・定期購入の条件の表示項目と、最終確認画面での表示の注意。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["tokushoho", "legal", "template", "ec"],
    aliases: [
      "特定商取引法 表記",
      "特商法",
      "特商法 表記",
      "通信販売 表示",
      "返品 特約",
      "定期購入 表示",
    ],
    caution:
      "骨子であり法的助言ではない。自分の事業が通信販売に当たるか、表示項目の要件は消費者庁の資料や専門家で確認する。",
    verified:
      "必須の表示項目（返品・支払・引渡・定期購入）が入っていることをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "business-plan-template.md",
    example: "business-plan-template.example.md",
    title:
      "事業計画書・収支計画テンプレート（市場・売上の積み上げ・費用・損益分岐点・資金計画・感度）",
    purpose:
      "事業概要、市場と顧客、売上の積み上げ、固定費と変動費、損益分岐点、資金計画（使い道と調達の一致）、体制、リスク、感度分析。融資・補助金・社内承認向け。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["business-plan", "finance", "template"],
    aliases: [
      "収支 計画",
      "事業 計画書",
      "資金 調達 事業計画書",
      "融資 事業計画",
      "補助金 事業計画",
      "損益 計画",
    ],
    caution:
      "書式の雛形。数字は例であり、実際の根拠で置き換える。補助金・融資は独自の様式があれば、その様式へ内容を移す。",
    verified:
      "表の売上の例が「新規顧客数 × 客単価」と一致し、営業利益の例が売上 - 費用の合計と一致することをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "persona-journey-template.md",
    example: "persona-journey-template.example.md",
    title:
      "ペルソナ・カスタマージャーニーテンプレート（実データから作る・段階別の感情と改善の優先順位）",
    purpose:
      "ペルソナ（根拠つき）、認知から継続までのジャーニー（行動・接点・考え・感情・困りごと・改善の機会）、改善の優先順位。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["persona", "ux", "template"],
    aliases: [
      "ペルソナ",
      "カスタマージャーニー",
      "ジャーニーマップ",
      "ユーザー 調査 インタビュー 設計",
      "UX 設計",
      "顧客 体験",
    ],
    caution: "書式の雛形。ペルソナは想像ではなく調査の事実から作る。",
    verified:
      "必須の見出し（ペルソナ・ジャーニー・優先順位）が揃っていることをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "daily-weekly-report-template.md",
    example: "daily-weekly-report-template.example.md",
    title:
      "日報・週報テンプレート（成果・時間・困りごと・進捗の色・来週の予定）",
    purpose:
      "日報（成果・時間・明日の予定・困りごと）と週報（目標に対する結果・進捗の色・来週の予定・依頼事項・振り返り）。稼働報告の元データになる。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["report", "daily", "weekly", "template"],
    aliases: [
      "日報",
      "週報",
      "日報 テンプレート",
      "週報 テンプレート",
      "作業 報告",
      "稼働 記録",
    ],
    caution: "書式の雛形。勤務時間の記録は労務管理の規程に従う。",
    verified: "必須の見出しと表の列が揃っていることをテストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "requirements-hearing-sheet.md",
    example: "requirements-hearing-sheet.example.md",
    title: "要件ヒアリングシート",
    purpose:
      "目的・利用者・機能/非機能・環境・体制・運用・リスクまで、初回打ち合わせで確認する 35 項目超のシート。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["requirements", "hearing", "freelance", "template"],
    aliases: ["要件定義", "ヒアリング", "打ち合わせ", "要件確認"],
    caution:
      "案件の規模に合わせて項目を取捨選択する。回答の空欄は見積もりの前提に反映する。",
    verified: "節・チェック項目数と形式を静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "delivery-checklist.md",
    example: "delivery-checklist.example.md",
    title: "納品チェックリスト（成果物・品質・引き継ぎ・権利・検収）",
    purpose:
      "成果物・品質確認・アカウント/秘密情報の引き継ぎ・OSS ライセンス・検収・請求・納品後フォローの確認表。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["delivery", "checklist", "freelance", "handover"],
    aliases: ["納品", "検収", "引き継ぎ", "納品物一覧"],
    caution:
      "契約書の条項（権利帰属・検収・契約不適合責任）は契約ごとに確認する（法務の助言ではない）。",
    verified: "節・チェック項目数と形式を静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "readme-template.md",
    example: "readme-template.example.md",
    title: "プロジェクト README テンプレート",
    purpose:
      "概要・構成・セットアップ・環境変数表・コマンド・デプロイ・運用・障害時対応・権利を含む README の雛形。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["readme", "documentation", "handover", "template"],
    aliases: ["README", "ドキュメント", "引き継ぎ資料", "セットアップ手順"],
    caution:
      "手順は必ず新しい環境で実行して確認してから納品する。環境変数表は .env.example と一致させる。",
    verified: "必須の節とコードブロックの対応を静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "proposal-template.md",
    example: "proposal-template.example.md",
    title:
      "提案書テンプレート（課題・目標・範囲と対象外・進め方・費用・リスク）",
    purpose:
      "現状と課題、成功の基準、提案の範囲と対象外、方式と理由、日程、体制、費用、リスク、前提と次の一歩までをまとめる提案書のひな形。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["proposal", "document", "freelance", "template"],
    aliases: ["提案書", "提案資料", "企画書", "営業資料", "RFP回答", "提案"],
    caution:
      "〔 〕を案件の内容に置き換える。費用は見積書と一致させる。権利の帰属・秘密保持は契約書で定める（法務の助言ではない）。",
    verified: "節の構成・表の列数・置き換え箇所の形式を静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "requirements-spec-template.md",
    example: "requirements-spec-template.example.md",
    title: "要件定義書テンプレート（機能要件・非機能要件・受入基準・未決事項）",
    purpose:
      "背景と目的、利用者、業務の流れ、番号つきの機能要件と受入基準、画面・帳票、データ、外部連携、非機能要件、未決事項、合意の方法までをまとめる要件定義書のひな形。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["requirements", "specification", "document", "template"],
    aliases: [
      "要件定義書",
      "要件定義",
      "要求仕様書",
      "仕様書",
      "機能要件",
      "非機能要件",
      "受入基準",
    ],
    caution:
      "〔 〕を置き換える。受入基準は合否が分かる文にし、非機能要件には数値を入れる。決まっていない事項は未決事項に移して期限を付ける。",
    verified: "節の構成・表の列数・要件 ID の形式を静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "basic-design-template.md",
    example: "basic-design-template.example.md",
    title:
      "基本設計書テンプレート（構成・画面・データ・API・権限・例外・運用）",
    purpose:
      "システム構成（Mermaid の図）、画面、データ（ER 図）、API、権限の表、外部連携・バッチ、例外処理、セキュリティ、運用・監視、設計上の決定と未決事項をまとめる基本設計書のひな形。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["design", "architecture", "document", "mermaid", "template"],
    aliases: [
      "基本設計書",
      "設計書",
      "外部設計書",
      "システム設計書",
      "アーキテクチャ設計",
      "構成図",
      "画面設計",
      "API設計",
    ],
    caution:
      "〔 〕を置き換える。図の Mermaid は例なので、実際の構成に書き換える。ER 図とテーブル定義はスキーマの SQL から生成すると実装とずれにくい。",
    verified:
      "節の構成・表の列数・Mermaid のコードブロックの対応を静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "test-plan-template.md",
    example: "test-plan-template.example.md",
    title:
      "テスト計画書・テスト項目書テンプレート（種類・基準・項目・不具合の扱い）",
    purpose:
      "テストの範囲、種類と担当、開始・終了の基準、環境とデータ、要件と結び付けたテスト項目（正常・異常・境界・権限・競合・性能）、観点の確認、不具合の重大度、日程と報告をまとめるひな形。",
    area: "テスト",
    tech: ["Markdown"],
    category: "Config",
    tags: ["test-plan", "qa", "acceptance", "document", "template"],
    aliases: [
      "テスト計画書",
      "テスト仕様書",
      "テスト項目書",
      "試験項目",
      "受入テスト",
      "結合テスト",
      "テストケース",
      "検収",
    ],
    caution:
      "〔 〕を置き換える。項目は例なので、要件の受入基準から作り直す。本番の個人情報をテストデータにそのまま使わない。",
    verified: "節の構成・表の列数・チェック項目の形式を静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "operations-runbook-template.md",
    example: "operations-runbook-template.example.md",
    title:
      "運用手順書（Runbook）テンプレート（定常作業・デプロイ・監視・障害対応・復元）",
    purpose:
      "システムの概要、連絡先、権限、定常作業、デプロイと切り戻し、監視とアラート、障害対応の最初の 15 分、バックアップと復元、障害の記録をまとめる運用手順書のひな形。",
    area: "納品・案件運営",
    tech: ["Markdown"],
    category: "Config",
    tags: ["runbook", "operations", "incident", "document", "template"],
    aliases: [
      "運用手順書",
      "運用マニュアル",
      "Runbook",
      "障害対応手順",
      "保守手順",
      "引き継ぎ資料",
      "バックアップ手順",
      "復旧手順",
    ],
    caution:
      "〔 〕を置き換える。コマンドは実際に実行して確かめたものだけを書く。秘密情報の値は書かず、保管場所だけを書く。",
    verified:
      "節の構成・表の列数・チェック項目の形式・秘密情報が含まれないことを静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "data-platform-design-template.md",
    example: "data-platform-design-template.example.md",
    title:
      "データ基盤設計書テンプレート（Databricks レイクハウス: 層・取り込み・品質・権限・運用・費用）",
    purpose:
      "Databricks のレイクハウスを設計するときの設計書のひな形。全体構成（Mermaid の図）、取り込み、Bronze / Silver / Gold の層と名前の付け方、データ品質、Unity Catalog の権限と個人情報、ジョブと運用、費用、既存の仕組みからの移行、決定事項をまとめる。",
    area: "納品・案件運営",
    tech: ["Markdown", "Databricks"],
    category: "Config",
    tags: [
      "Databricks",
      "data-platform",
      "lakehouse",
      "design",
      "document",
      "template",
    ],
    aliases: [
      "データ基盤設計書",
      "データ基盤",
      "レイクハウス設計",
      "Databricks設計書",
      "メダリオンアーキテクチャ",
      "DWH設計",
      "データ分析基盤",
      "データ基盤構築",
      "DWH移行",
    ],
    caution:
      "〔 〕を置き換える。構成・費用の数字は例なので、利用するクラウド・契約・データ量で見積もり直す。権限と個人情報の扱いは依頼主の管理者と確認する。",
    verified:
      "節の構成・表の列数・Mermaid のコードブロックの対応を静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "databricks-migration-plan-template.md",
    example: "databricks-migration-plan-template.example.md",
    title:
      "Databricks 移行計画書テンプレート（棚卸し・波の計画・新旧の突き合わせ・並行稼働・切り替えと切り戻し）",
    purpose:
      "既存の DWH・Hadoop・バッチから Databricks へ移行する計画書のひな形。棚卸し、方式（型と値の対応・データの運び方）、波に分けた計画、過去分の取り込み、新旧の突き合わせの基準、切り替えと切り戻し、体制・費用・リスクをまとめる。",
    area: "納品・案件運営",
    tech: ["Markdown", "Databricks"],
    category: "Config",
    tags: ["Databricks", "migration", "dwh", "plan", "document", "template"],
    aliases: [
      "移行計画書",
      "DWH移行",
      "データ移行",
      "Hadoop移行",
      "マイグレーション",
      "並行稼働",
      "切り替え計画",
      "切り戻し",
      "移行計画",
    ],
    caution:
      "〔 〕を置き換える。合格の基準と期間は例なので、移行元の製品・データ量・締め処理に合わせて決め直す。契約の終了日と並行稼働の費用は、依頼主と確認する。",
    verified: "節の構成・表の列数・置き換え箇所の形式を静的テストで確認済み。",
    runtime: "unknown",
  },
  {
    main: "databricks-production-readiness-checklist.md",
    example: "databricks-production-readiness-checklist.example.md",
    title:
      "Databricks 本番移行前チェックリスト（再実行・品質・性能と費用・権限・配置・監視）",
    purpose:
      "Databricks のジョブやパイプラインを本番で動かす前の確認表。再実行と整合性、データ品質、性能と費用、セキュリティと権限、配置と変更、監視と運用、引き継ぎの 7 つの観点で確認する。",
    area: "納品・案件運営",
    tech: ["Markdown", "Databricks"],
    category: "Config",
    tags: [
      "Databricks",
      "checklist",
      "production-readiness",
      "review",
      "template",
    ],
    aliases: [
      "本番移行前チェック",
      "本番リリース前チェック",
      "リリース判定",
      "運用受け入れ",
      "プロダクションレディネス",
      "レビュー観点",
      "設計レビュー",
      "非機能要件",
    ],
    caution:
      "項目は一般的な観点なので、案件の構成（ストリームの有無・個人情報の有無・利用するクラウド）に合わせて足し引きする。読んで判断せず、再実行や復元は実際に試す。",
    verified: "節・チェック項目数と形式を静的テストで確認済み。",
    runtime: "unknown",
  },
  // --- クラウド（Terraform）: AWS / Azure / Google Cloud
  {
    main: "aws-network.tf",
    example: "aws-network.example.md",
    title:
      "AWS ネットワーク基盤（VPC・複数 AZ のサブネット・NAT・フローログ・S3 エンドポイント）",
    purpose:
      "複数 AZ のパブリック/プライベートサブネット、NAT（1 台 or AZ ごと）、VPC フローログ、S3 ゲートウェイエンドポイント、全拒否の既定 SG を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "AWS"],
    category: "Config",
    tags: ["terraform", "iac", "aws", "vpc", "network", "nat"],
    aliases: [
      "AWSのVPCを作りたい",
      "AWSのネットワーク構築",
      "サブネットとNATゲートウェイ",
      "VPCフローログ",
      "AWSをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（AWS 6.0.0 と 6.73.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/aws-network/main.tf",
  },
  {
    main: "aws-ecs-fargate.tf",
    example: "aws-ecs-fargate.example.md",
    title:
      "AWS コンテナ実行（ECR + ECS Fargate + ALB の HTTPS・オートスケール）",
    purpose:
      "ECR（タグ不変・スキャン）、ECS Fargate のサービス（プライベート・ARM64・読み取り専用ルート）、ALB（HTTPS・HTTP→HTTPS）、CPU のオートスケール、デプロイ失敗時の自動ロールバックを作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "AWS"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "aws",
      "ecs",
      "fargate",
      "alb",
      "ecr",
      "container",
    ],
    aliases: [
      "AWSでコンテナを動かしたい",
      "ECS Fargateの構築",
      "Dockerアプリを AWS にデプロイ",
      "ALBとECS",
      "AWSでWebアプリを公開",
      "AWSをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（AWS 6.0.0 と 6.73.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/aws-ecs-fargate/main.tf",
  },
  {
    main: "aws-lambda-api.tf",
    example: "aws-lambda-api.example.md",
    title:
      "AWS サーバーレス API（Lambda + API Gateway HTTP API・アクセスログ・スロットリング）",
    purpose:
      "zip から Lambda（arm64・JSON ログ・X-Ray）を作り、API Gateway の HTTP API（CORS・スロットリング・アクセスログ）で公開する Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "AWS"],
    category: "Config",
    tags: ["terraform", "iac", "aws", "lambda", "api-gateway", "serverless"],
    aliases: [
      "AWS Lambdaを作りたい",
      "サーバーレスAPIをAWSで",
      "API GatewayとLambda",
      "AWSでサーバーレス",
      "AWSをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（AWS 6.0.0 と 6.73.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/aws-lambda-api/main.tf",
  },
  {
    main: "aws-s3-cloudfront.tf",
    example: "aws-s3-cloudfront.example.md",
    title:
      "AWS 静的サイト配信（非公開 S3 + CloudFront OAC・HTTPS・セキュリティヘッダー・SPA）",
    purpose:
      "バケットを公開せず CloudFront（OAC）からだけ読ませる。バージョニング・暗号化・TLS 以外の拒否・セキュリティヘッダー・SPA のフォールバック・独自ドメインに対応した Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "AWS"],
    category: "Config",
    tags: ["terraform", "iac", "aws", "s3", "cloudfront", "cdn", "static-site"],
    aliases: [
      "S3とCloudFrontで静的サイト",
      "AWSでSPAを配信",
      "S3バケットを作りたい",
      "AWSのCDN",
      "AWSをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（AWS 6.0.0 と 6.73.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/aws-s3-cloudfront/main.tf",
  },
  {
    main: "aws-rds-postgres.tf",
    example: "aws-rds-postgres.example.md",
    title:
      "AWS データベース（RDS for PostgreSQL・TLS 強制・パスワード自動管理・Multi-AZ）",
    purpose:
      "プライベートの RDS for PostgreSQL を作る。暗号化・TLS 強制・Secrets Manager によるパスワードの生成とローテーション・IAM 認証・Multi-AZ・自動バックアップ・削除保護つきの Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "AWS"],
    category: "Config",
    tags: ["terraform", "iac", "aws", "rds", "postgresql", "database"],
    aliases: [
      "AWSでPostgreSQLを作りたい",
      "RDSの構築",
      "AWSのデータベース",
      "AuroraではなくRDS",
      "AWSをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（AWS 6.0.0 と 6.73.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/aws-rds-postgres/main.tf",
  },
  {
    main: "aws-messaging-cache.tf",
    example: "aws-messaging-cache.example.md",
    title:
      "AWS メッセージングとキャッシュ（SNS → SQS・デッドレター・ElastiCache Valkey/Redis）",
    purpose:
      "SNS トピックから SQS キューへ配信（デッドレターキュー・暗号化・DLQ のアラーム）し、ElastiCache（Valkey/Redis、TLS・AUTH・暗号化・自動フェイルオーバー）を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "AWS"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "aws",
      "sqs",
      "sns",
      "elasticache",
      "redis",
      "valkey",
      "queue",
    ],
    aliases: [
      "AWSでキューを作りたい",
      "SQSとSNS",
      "AWSでRedisを使いたい",
      "ElastiCacheの構築",
      "デッドレターキュー",
      "AWSをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（AWS 6.0.0 と 6.73.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/aws-messaging-cache/main.tf",
  },
  {
    main: "aws-eks.tf",
    example: "aws-eks.example.md",
    title:
      "AWS Kubernetes（EKS・API 認証モード・Secret の KMS 暗号化・マネージドノード・アドオン）",
    purpose:
      "EKS クラスター（アクセスエントリによる権限管理・API エンドポイントの CIDR 制限・Secret の KMS 暗号化・制御プレーンのログ）、マネージドノードグループ、主要アドオン（VPC CNI・CoreDNS・kube-proxy・Pod Identity）を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "AWS"],
    category: "Config",
    tags: ["terraform", "iac", "aws", "eks", "kubernetes", "k8s"],
    aliases: [
      "EKSを構築したい",
      "AWSでKubernetes",
      "EKSクラスター",
      "AWSをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（AWS 6.0.0 と 6.73.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/aws-eks/main.tf",
  },
  {
    main: "aws-github-oidc.tf",
    example: "aws-github-oidc.example.md",
    title: "AWS × GitHub Actions の OIDC 連携（アクセスキーなしでデプロイ）",
    purpose:
      "GitHub Actions から長期のアクセスキーなしで AWS にデプロイするための OIDC プロバイダーと IAM ロール。リポジトリとブランチ/環境で信頼を絞る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "AWS"],
    category: "Config",
    tags: ["terraform", "iac", "aws", "github-actions", "oidc", "iam", "ci-cd"],
    aliases: [
      "GitHub ActionsからAWSにデプロイ",
      "AWSのOIDC連携",
      "アクセスキーを使わずにデプロイ",
      "AWSをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（AWS 6.0.0 と 6.73.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/aws-github-oidc/main.tf",
  },
  {
    main: "azure-network.tf",
    example: "azure-network.example.md",
    title: "Azure ネットワーク基盤（VNet・用途別サブネット・NSG・NAT Gateway）",
    purpose:
      "VNet と用途別のサブネット（Container Apps・PostgreSQL の委任、プライベートエンドポイント、AKS）、インターネットからの受信を拒否する NSG、固定の送信元 IP の NAT Gateway を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Azure"],
    category: "Config",
    tags: ["terraform", "iac", "azure", "vnet", "network", "nsg", "nat"],
    aliases: [
      "AzureのVNetを作りたい",
      "Azureのネットワーク構築",
      "サブネットとNSG",
      "AzureをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（azurerm 4.65.0 と 4.81.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/azure-network/main.tf",
  },
  {
    main: "azure-container-apps.tf",
    example: "azure-container-apps.example.md",
    title:
      "Azure コンテナ実行（ACR + Container Apps・マネージド ID・HTTPS・自動スケール）",
    purpose:
      "ACR（管理者ユーザー無効）とマネージド ID による pull、Container Apps（HTTPS のみ・ヘルスチェック・HTTP の同時接続数でスケール）、Log Analytics を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Azure"],
    category: "Config",
    tags: ["terraform", "iac", "azure", "container-apps", "acr", "container"],
    aliases: [
      "Azureでコンテナを動かしたい",
      "Azure Container Appsの構築",
      "DockerアプリをAzureにデプロイ",
      "AzureでWebアプリを公開",
      "AzureをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（azurerm 4.65.0 と 4.81.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/azure-container-apps/main.tf",
  },
  {
    main: "azure-functions.tf",
    example: "azure-functions.example.md",
    title:
      "Azure サーバーレス（Functions Flex Consumption・キーなしのストレージ・Application Insights）",
    purpose:
      "Flex Consumption プランの Azure Functions（Linux）を作る。デプロイ用ストレージは共有キー無効でマネージド ID 接続、HTTPS のみ、Application Insights つきの Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Azure"],
    category: "Config",
    tags: ["terraform", "iac", "azure", "azure-functions", "serverless"],
    aliases: [
      "Azure Functionsを作りたい",
      "Azureでサーバーレス",
      "Azureの関数アプリ",
      "AzureをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（azurerm 4.65.0 と 4.81.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/azure-functions/main.tf",
  },
  {
    main: "azure-storage-frontdoor.tf",
    example: "azure-storage-frontdoor.example.md",
    title:
      "Azure 静的サイト配信（Storage 静的 Web サイト + Front Door・HTTPS 強制・圧縮）",
    purpose:
      "Storage アカウント（ZRS・TLS 1.2・バージョニング・論理削除）の静的 Web サイトを Front Door Standard（HTTPS へのリダイレクト・圧縮・キャッシュ）で配信する Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Azure"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "azure",
      "storage",
      "front-door",
      "cdn",
      "static-site",
    ],
    aliases: [
      "Azureで静的サイトを配信",
      "Azure Front Door",
      "Azure Storageを作りたい",
      "AzureでSPAを公開",
      "AzureをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（azurerm 4.65.0 と 4.81.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/azure-storage-frontdoor/main.tf",
  },
  {
    main: "azure-postgres-flexible.tf",
    example: "azure-postgres-flexible.example.md",
    title:
      "Azure データベース（PostgreSQL Flexible Server・VNet 統合・Entra ID 認証・HA）+ Key Vault",
    purpose:
      "公開アクセスなしの PostgreSQL Flexible Server（VNet 統合・プライベート DNS・Entra ID 認証・ゾーン冗長 HA・自動拡張）と、管理者パスワードを保存する Key Vault（RBAC・消去保護）を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Azure"],
    category: "Config",
    tags: ["terraform", "iac", "azure", "postgresql", "database", "key-vault"],
    aliases: [
      "AzureでPostgreSQLを作りたい",
      "Azure Database for PostgreSQL",
      "Azureのデータベース",
      "Key Vaultを作りたい",
      "AzureをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（azurerm 4.65.0 と 4.81.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/azure-postgres-flexible/main.tf",
  },
  {
    main: "azure-messaging-cache.tf",
    example: "azure-messaging-cache.example.md",
    title:
      "Azure メッセージングとキャッシュ（Service Bus・デッドレター・Azure Managed Redis）",
    purpose:
      "Service Bus（キュー・トピック・デッドレター・接続文字列を無効にしてマネージド ID で接続）と、Azure Managed Redis（TLS・アクセスキー無効）を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Azure"],
    category: "Config",
    tags: ["terraform", "iac", "azure", "service-bus", "redis", "queue"],
    aliases: [
      "Azureでキューを作りたい",
      "Azure Service Bus",
      "AzureでRedisを使いたい",
      "AzureをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（azurerm 4.65.0 と 4.81.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/azure-messaging-cache/main.tf",
  },
  {
    main: "azure-aks.tf",
    example: "azure-aks.example.md",
    title:
      "Azure Kubernetes（AKS・Entra ID + Azure RBAC・ワークロード ID・Cilium・自動アップグレード）",
    purpose:
      "AKS（ローカルアカウント無効・Entra ID + Azure RBAC・OIDC 発行者とワークロード ID・Azure CNI Overlay + Cilium・Azure Policy・パッチの自動アップグレードと保守時間帯・Container Insights）を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Azure"],
    category: "Config",
    tags: ["terraform", "iac", "azure", "aks", "kubernetes", "k8s"],
    aliases: [
      "AKSを構築したい",
      "AzureでKubernetes",
      "AKSクラスター",
      "AzureをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（azurerm 4.65.0 と 4.81.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/azure-aks/main.tf",
  },
  {
    main: "azure-github-oidc.tf",
    example: "azure-github-oidc.example.md",
    title:
      "Azure × GitHub Actions の OIDC 連携（マネージド ID + フェデレーション資格情報）",
    purpose:
      "GitHub Actions からシークレットなしで Azure にデプロイするためのユーザー割り当てマネージド ID、フェデレーション資格情報、ロール割り当てを作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Azure"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "azure",
      "github-actions",
      "oidc",
      "managed-identity",
      "ci-cd",
    ],
    aliases: [
      "GitHub ActionsからAzureにデプロイ",
      "AzureのOIDC連携",
      "シークレットなしでAzureにデプロイ",
      "AzureをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（azurerm 4.65.0 と 4.81.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/azure-github-oidc/main.tf",
  },
  {
    main: "gcp-network.tf",
    example: "gcp-network.example.md",
    title:
      "GCP ネットワーク基盤（カスタム VPC・限定公開の Google アクセス・GKE 用範囲・Cloud NAT）",
    purpose:
      "カスタムモードの VPC とサブネット（限定公開の Google アクセス・GKE 用のセカンダリ範囲・フローログ）、Cloud Router と Cloud NAT、任意で IAP 経由の SSH だけを許可するファイアウォールを作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Google Cloud"],
    category: "Config",
    tags: ["terraform", "iac", "gcp", "vpc", "network", "cloud-nat"],
    aliases: [
      "GCPのVPCを作りたい",
      "Google Cloudのネットワーク構築",
      "Cloud NAT",
      "Google CloudをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（google 7.0.0 と 7.46.2）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/gcp-network/main.tf",
  },
  {
    main: "gcp-cloud-run.tf",
    example: "gcp-cloud-run.example.md",
    title:
      "GCP コンテナ実行（Artifact Registry + Cloud Run・専用サービスアカウント・Secret Manager）",
    purpose:
      "Artifact Registry（タグ不変・古いイメージの整理）と Cloud Run（専用のサービスアカウント・Secret Manager の値を環境変数に・最小/最大インスタンス・公開は任意・削除保護）を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Google Cloud"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "gcp",
      "cloud-run",
      "artifact-registry",
      "container",
    ],
    aliases: [
      "GCPでコンテナを動かしたい",
      "Cloud Runの構築",
      "DockerアプリをGoogle Cloudにデプロイ",
      "GCPでWebアプリを公開",
      "Google CloudをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（google 7.0.0 と 7.46.2）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/gcp-cloud-run/main.tf",
  },
  {
    main: "gcp-cloud-functions.tf",
    example: "gcp-cloud-functions.example.md",
    title:
      "GCP サーバーレス関数（Cloud Run functions 第 2 世代・ソースバケット・専用サービスアカウント）",
    purpose:
      "zip のソースから Cloud Run functions（第 2 世代、HTTP トリガー・既定は認証必須・専用のサービスアカウント）を作る Terraform モジュール。ソースが変わったら自動で再デプロイする。",
    area: "インフラ",
    tech: ["Terraform", "Google Cloud"],
    category: "Config",
    tags: ["terraform", "iac", "gcp", "cloud-functions", "serverless"],
    aliases: [
      "Cloud Functionsを作りたい",
      "GCPでサーバーレス",
      "Google Cloudの関数",
      "Google CloudをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（google 7.0.0 と 7.46.2）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/gcp-cloud-functions/main.tf",
  },
  {
    main: "gcp-storage-cdn.tf",
    example: "gcp-storage-cdn.example.md",
    title:
      "GCP 静的サイト配信（Cloud Storage + HTTPS ロードバランサー + Cloud CDN・マネージド証明書）",
    purpose:
      "Cloud Storage のバケットを外部 HTTPS ロードバランサー + Cloud CDN（マネージド証明書・HTTP→HTTPS・古い版の整理）で配信する Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Google Cloud"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "gcp",
      "cloud-storage",
      "cloud-cdn",
      "load-balancer",
      "static-site",
    ],
    aliases: [
      "GCPで静的サイトを配信",
      "Cloud CDN",
      "Cloud Storageのバケットを作りたい",
      "Google CloudでSPAを公開",
      "Google CloudをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（google 7.0.0 と 7.46.2）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/gcp-storage-cdn/main.tf",
  },
  {
    main: "gcp-cloud-sql.tf",
    example: "gcp-cloud-sql.example.md",
    title:
      "GCP データベース（Cloud SQL for PostgreSQL・プライベート IP・TLS 必須・HA・PITR）",
    purpose:
      "プライベートサービスアクセスと、プライベート IP のみの Cloud SQL for PostgreSQL（TLS 必須・リージョン HA・PITR・IAM 認証・Query Insights・二重の削除保護）、アプリ用ユーザーのパスワードを Secret Manager に保存する Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Google Cloud"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "gcp",
      "cloud-sql",
      "postgresql",
      "database",
      "secret-manager",
    ],
    aliases: [
      "GCPでPostgreSQLを作りたい",
      "Cloud SQLの構築",
      "Google Cloudのデータベース",
      "Google CloudをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（google 7.0.0 と 7.46.2）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/gcp-cloud-sql/main.tf",
  },
  {
    main: "gcp-pubsub-memorystore.tf",
    example: "gcp-pubsub-memorystore.example.md",
    title:
      "GCP メッセージングとキャッシュ（Pub/Sub・デッドレター・再試行・Memorystore for Redis）",
    purpose:
      "Pub/Sub（トピック・サブスクリプション・デッドレターと必要な権限・指数バックオフの再試行・push も可）と、Memorystore for Redis（プライベートサービスアクセス・TLS・AUTH・HA）を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Google Cloud"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "gcp",
      "pubsub",
      "memorystore",
      "redis",
      "queue",
    ],
    aliases: [
      "GCPでキューを作りたい",
      "Pub/Subの構築",
      "GCPでRedisを使いたい",
      "Memorystore",
      "Google CloudをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（google 7.0.0 と 7.46.2）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/gcp-pubsub-memorystore/main.tf",
  },
  {
    main: "gcp-gke.tf",
    example: "gcp-gke.example.md",
    title:
      "GCP Kubernetes（GKE Autopilot・限定公開ノード・承認済みネットワーク・削除保護）",
    purpose:
      "GKE Autopilot（限定公開ノード・コントロールプレーンへの接続元の制限・リリースチャンネル・保守時間帯・Workload Identity・削除保護）を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Google Cloud"],
    category: "Config",
    tags: ["terraform", "iac", "gcp", "gke", "kubernetes", "k8s"],
    aliases: [
      "GKEを構築したい",
      "GCPでKubernetes",
      "GKE Autopilot",
      "Google CloudをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（google 7.0.0 と 7.46.2）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/gcp-gke/main.tf",
  },
  {
    main: "gcp-github-oidc.tf",
    example: "gcp-github-oidc.example.md",
    title:
      "GCP × GitHub Actions の Workload Identity 連携（鍵ファイルなしでデプロイ）",
    purpose:
      "GitHub Actions からサービスアカウントの鍵なしで Google Cloud にデプロイするための Workload Identity プール・プロバイダー（リポジトリとブランチで条件を絞る）・デプロイ用サービスアカウントを作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Google Cloud"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "gcp",
      "github-actions",
      "oidc",
      "workload-identity",
      "ci-cd",
    ],
    aliases: [
      "GitHub ActionsからGCPにデプロイ",
      "GCPのWorkload Identity連携",
      "鍵ファイルなしでGoogle Cloudにデプロイ",
      "Google CloudをTerraformで構築",
      "IaC",
      "インフラのコード化",
    ],
    caution:
      "適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（google 7.0.0 と 7.46.2）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。",
    place: "modules/gcp-github-oidc/main.tf",
  },
  // --- Cloudflare / Vercel（Terraform）
  {
    main: "cloudflare-zone.tf",
    example: "cloudflare-zone.example.md",
    title:
      "Cloudflare ゾーン（安全な既定設定: SSL Full (strict)・HTTPS 強制・TLS 1.2・HSTS + DNS レコード）",
    purpose:
      "ゾーンを作成（または既存を参照）し、SSL Full (strict)・HTTPS への自動転送・TLS 1.2 以上・TLS 1.3・HSTS などの安全な既定設定と、DNS レコードを map でまとめて管理する Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Cloudflare"],
    category: "Config",
    tags: ["terraform", "iac", "cloudflare", "dns", "ssl", "hsts"],
    aliases: [
      "CloudflareのDNSを設定したい",
      "Cloudflareのゾーン設定",
      "ドメインをCloudflareに移す",
      "CloudflareでSSLとHSTS",
      "CloudflareをTerraformで構築",
      "IaC",
    ],
    caution:
      "適用前に terraform plan で作成・変更・削除されるものを確認する。API トークンは必要な権限だけに絞る。state には秘密情報が残るため、リモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（cloudflare 5.14.0 と 5.29.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。",
    place: "modules/cloudflare-zone/main.tf",
  },
  {
    main: "cloudflare-waf.tf",
    example: "cloudflare-waf.example.md",
    title:
      "Cloudflare WAF（管理画面の IP 制限・国の遮断・攻撃パスの遮断・ログイン/API のレート制限）",
    purpose:
      "Cloudflare のカスタムルール（管理画面を許可 IP だけに・国単位の遮断・.env や wp-login などの攻撃パスの遮断）と、ログイン・API への IP ごとのレート制限を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Cloudflare"],
    category: "Config",
    tags: ["terraform", "iac", "cloudflare", "waf", "rate-limit", "firewall"],
    aliases: [
      "CloudflareのWAFを設定したい",
      "Cloudflareでレート制限",
      "管理画面をIPで制限",
      "Cloudflareのファイアウォールルール",
      "CloudflareをTerraformで構築",
      "IaC",
    ],
    caution:
      "適用前に terraform plan で作成・変更・削除されるものを確認する。API トークンは必要な権限だけに絞る。state には秘密情報が残るため、リモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（cloudflare 5.14.0 と 5.29.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。",
    place: "modules/cloudflare-waf/main.tf",
  },
  {
    main: "cloudflare-workers-resources.tf",
    example: "cloudflare-workers-resources.example.md",
    title:
      "Cloudflare Workers の周辺リソース（KV・R2・D1・Queues とデッドレター・独自ドメイン）",
    purpose:
      "Workers から使う KV・R2・D1・Queues（デッドレターキューつき）と、Worker の独自ドメインを作る Terraform モジュール。出力の ID を wrangler の設定に書く。",
    area: "インフラ",
    tech: ["Terraform", "Cloudflare"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "cloudflare",
      "workers",
      "kv",
      "r2",
      "d1",
      "queues",
    ],
    aliases: [
      "Cloudflare Workersのリソースを作りたい",
      "R2バケットを作りたい",
      "D1データベースを作りたい",
      "Cloudflare KV",
      "Cloudflare Queues",
      "CloudflareをTerraformで構築",
      "IaC",
    ],
    caution:
      "適用前に terraform plan で作成・変更・削除されるものを確認する。API トークンは必要な権限だけに絞る。state には秘密情報が残るため、リモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（cloudflare 5.14.0 と 5.29.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。",
    place: "modules/cloudflare-workers-resources/main.tf",
  },
  {
    main: "cloudflare-pages.tf",
    example: "cloudflare-pages.example.md",
    title:
      "Cloudflare Pages（Git 連携・独自ドメイン・本番/プレビューの環境変数と秘密）",
    purpose:
      "Cloudflare Pages のプロジェクト（GitHub 連携またはダイレクトアップロード・ビルド設定・nodejs_compat）、本番とプレビューの環境変数（秘密は secret_text）、独自ドメインと DNS を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Cloudflare"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "cloudflare",
      "pages",
      "static-site",
      "jamstack",
    ],
    aliases: [
      "Cloudflare Pagesを構築したい",
      "Cloudflareで静的サイトを公開",
      "Cloudflare Pagesの独自ドメイン",
      "CloudflareをTerraformで構築",
      "IaC",
    ],
    caution:
      "適用前に terraform plan で作成・変更・削除されるものを確認する。API トークンは必要な権限だけに絞る。state には秘密情報が残るため、リモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（cloudflare 5.14.0 と 5.29.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。",
    place: "modules/cloudflare-pages/main.tf",
  },
  {
    main: "cloudflare-access.tf",
    example: "cloudflare-access.example.md",
    title:
      "Cloudflare Zero Trust Access（管理画面・社内ツールをログインした人だけに公開）",
    purpose:
      "アプリを改修せずに、管理画面や社内ツールの入口で認証をかける Zero Trust Access のアプリとポリシー（許可するメール・ドメイン、セッション時間、Cookie の安全設定）を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Cloudflare"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "cloudflare",
      "zero-trust",
      "access",
      "authentication",
    ],
    aliases: [
      "管理画面にログインをかけたい",
      "Cloudflare Access",
      "社内ツールを社員だけに公開",
      "Zero Trustで保護",
      "CloudflareをTerraformで構築",
      "IaC",
    ],
    caution:
      "適用前に terraform plan で作成・変更・削除されるものを確認する。API トークンは必要な権限だけに絞る。state には秘密情報が残るため、リモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（cloudflare 5.14.0 と 5.29.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。",
    place: "modules/cloudflare-access/main.tf",
  },
  {
    main: "cloudflare-tunnel.tf",
    example: "cloudflare-tunnel.example.md",
    title:
      "Cloudflare Tunnel（受信ポートを開けずにサーバー・社内サービスを公開）",
    purpose:
      "cloudflared が外向きに接続するトンネル（ダッシュボード管理の設定・ホスト名ごとの振り分け・該当なしは 404）と DNS レコードを作り、サーバーで使うトークンを出力する Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Cloudflare"],
    category: "Config",
    tags: [
      "terraform",
      "iac",
      "cloudflare",
      "tunnel",
      "cloudflared",
      "zero-trust",
    ],
    aliases: [
      "Cloudflare Tunnelを作りたい",
      "ポートを開けずにサーバーを公開",
      "自宅や社内のサーバーを公開",
      "cloudflared",
      "CloudflareをTerraformで構築",
      "IaC",
    ],
    caution:
      "適用前に terraform plan で作成・変更・削除されるものを確認する。API トークンは必要な権限だけに絞る。state には秘密情報が残るため、リモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（cloudflare 5.14.0 と 5.29.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。",
    place: "modules/cloudflare-tunnel/main.tf",
  },
  {
    main: "vercel-project.tf",
    example: "vercel-project.example.md",
    title:
      "Vercel プロジェクト（Git 連携・プレビューの保護・フォーク PR の承認・環境変数・独自ドメイン）",
    purpose:
      "Vercel のプロジェクト（GitHub 連携・プレビューはチームのメンバーだけ・フォークからの PR は承認制・ソースマップの保護）、環境変数（秘密は sensitive）、独自ドメインと www→apex のリダイレクトを作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Vercel"],
    category: "Config",
    tags: ["terraform", "iac", "vercel", "nextjs", "deployment"],
    aliases: [
      "Vercelのプロジェクトを作りたい",
      "VercelをTerraformで管理",
      "Vercelの環境変数",
      "Vercelの独自ドメイン",
      "Next.jsをVercelにデプロイ",
      "VercelをTerraformで構築",
      "IaC",
    ],
    caution:
      "適用前に terraform plan で作成・変更・削除されるものを確認する。API トークンは必要な権限だけに絞る。state には秘密情報が残るため、リモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（vercel 5.4.0 と 5.27.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。",
    place: "modules/vercel-project/main.tf",
  },
  {
    main: "vercel-firewall.tf",
    example: "vercel-firewall.example.md",
    title:
      "Vercel ファイアウォール（レート制限・攻撃パスの遮断・IP 遮断・OWASP）",
    purpose:
      "Vercel のファイアウォール設定（API・ログインの IP ごとのレート制限、.env・.git・wp-admin などの遮断、IP の遮断、任意で OWASP のマネージドルール）を作る Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Vercel"],
    category: "Config",
    tags: ["terraform", "iac", "vercel", "waf", "firewall", "rate-limit"],
    aliases: [
      "VercelのWAFを設定したい",
      "Vercelでレート制限",
      "Vercelのファイアウォール",
      "VercelをTerraformで構築",
      "IaC",
    ],
    caution:
      "適用前に terraform plan で作成・変更・削除されるものを確認する。API トークンは必要な権限だけに絞る。state には秘密情報が残るため、リモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（vercel 5.4.0 と 5.27.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。",
    place: "modules/vercel-firewall/main.tf",
  },
  {
    main: "vercel-edge-config.tf",
    example: "vercel-edge-config.example.md",
    title:
      "Vercel Edge Config（機能フラグ・メンテナンス切り替えを再デプロイなしで配る）",
    purpose:
      "Vercel Edge Config と項目、読み取り用トークンを作り、接続文字列を sensitive な環境変数 EDGE_CONFIG としてプロジェクトに入れる Terraform モジュール。",
    area: "インフラ",
    tech: ["Terraform", "Vercel"],
    category: "Config",
    tags: ["terraform", "iac", "vercel", "edge-config", "feature-flags"],
    aliases: [
      "Vercel Edge Config",
      "機能フラグを配りたい",
      "メンテナンスモードを切り替えたい",
      "VercelをTerraformで構築",
      "IaC",
    ],
    caution:
      "適用前に terraform plan で作成・変更・削除されるものを確認する。API トークンは必要な権限だけに絞る。state には秘密情報が残るため、リモートバックエンドに暗号化して置く。",
    verified:
      "構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（vercel 5.4.0 と 5.27.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実環境への適用は未実施。",
    place: "modules/vercel-edge-config/main.tf",
  },
  // --- インフラ: 運用・配備（2026-11-24 追加）
  {
    main: "k8s-app.yaml",
    example: "k8s-app.example.md",
    title:
      "Kubernetes の Web アプリ一式（Deployment・Service・HPA・PDB・NetworkPolicy・Ingress・安全な既定値）",
    purpose:
      "非 root・読み取り専用・ケーパビリティなし・seccomp・トークンを載せない Pod、ゾーン分散・止めないローリング更新・停止前の猶予、3 種のプローブ、CPU の HPA と PDB、受信と送信を絞る NetworkPolicy、TLS の Ingress を 1 ファイルで。",
    area: "インフラ",
    tech: ["Kubernetes"],
    category: "Config",
    tags: ["kubernetes", "k8s", "deployment", "manifest"],
    aliases: [
      "Kubernetes マニフェスト",
      "Deployment",
      "Service",
      "HPA",
      "オートスケール",
      "PodDisruptionBudget",
      "Ingress",
      "k8s のデプロイ",
    ],
    caution:
      "名前・イメージのダイジェスト・ドメイン・資源の値を置き換える。NetworkPolicy は CNI が対応している場合だけ効く。preStop.sleep は Kubernetes 1.30 以上。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
  },
  {
    main: "k8s-cronjob.yaml",
    example: "k8s-cronjob.example.md",
    title:
      "Kubernetes の定期実行ジョブ（重複実行の防止・時間と再試行の上限・日本時間）",
    purpose:
      "前回が終わるまで次を始めない・取りこぼしは 10 分以内だけ・再試行 2 回・1 時間で強制終了・1 日で自動削除・Asia/Tokyo のスケジュールの CronJob を、安全な Pod 設定で。",
    area: "インフラ",
    tech: ["Kubernetes"],
    category: "Config",
    tags: ["kubernetes", "cronjob", "batch"],
    aliases: [
      "CronJob",
      "定期実行",
      "バッチ",
      "夜間ジョブ",
      "Kubernetes のジョブ",
    ],
    caution:
      "ジョブは冪等に作る（再試行で外部への書き込みが二重にならないように）。timeZone は Kubernetes 1.27 以上。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
  },
  {
    main: "kustomization.yaml",
    example: "kustomization.example.md",
    title:
      "Kustomize の共通部分と環境ごとの差分（本番の台数・イメージ・ドメイン）",
    purpose:
      "共通のマニフェストに名前空間・共通ラベル・イメージ・設定（中身のハッシュ付き ConfigMap）をまとめ、環境ごとの差分（台数・イメージのダイジェスト・ドメイン・設定値）を重ねる構成。",
    area: "インフラ",
    tech: ["Kubernetes"],
    category: "Config",
    tags: ["kustomize", "kubernetes", "gitops"],
    aliases: [
      "Kustomize",
      "環境ごとの設定",
      "overlay",
      "マニフェストの差分",
      "k8s の環境分け",
    ],
    caution:
      "秘密は configMapGenerator に入れない（External Secrets などで管理）。",
    verified:
      "kubectl kustomize で組み立てられることと、設定のハッシュ付きの名前が参照に反映されることをテストで確認済み。",
  },
  {
    main: "argocd-application.yaml",
    example: "argocd-application.example.md",
    title:
      "Argo CD の Application と AppProject（GitOps の自動同期・自己修復・範囲の制限）",
    purpose:
      "Git の Kustomize の本番用をクラスターへ自動で反映し、手の変更は戻し（selfHeal）、消したリソースは削除し（prune）、空の同期は止める。AppProject でリポジトリ・名前空間・リソースの種類を絞り、HPA の台数は差分にしない。",
    area: "インフラ",
    tech: ["Kubernetes", "Argo CD"],
    category: "Config",
    tags: ["argocd", "gitops", "kubernetes", "cd"],
    aliases: ["Argo CD", "GitOps", "継続的デプロイ", "自動同期", "k8s の CD"],
    caution:
      "prune は Git から消したものを本当に消す。最初は差分を確認してから有効にする。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
  },
  {
    main: "nginx.conf",
    example: "nginx.example.md",
    title:
      "nginx のリバースプロキシ（HTTPS・セキュリティヘッダー・SPA と API・WebSocket・ログインのレート制限）",
    purpose:
      "HTTP→HTTPS・TLS 1.2 / 1.3・HSTS と各種セキュリティヘッダー・版を隠す・隠しファイルを返さない・ハッシュ付き assets の長期キャッシュ・SPA のフォールバック・/api の転送（WebSocket・接続元 IP）・ログインの IP ごとのレート制限。",
    area: "インフラ",
    tech: ["nginx"],
    category: "Config",
    tags: ["nginx", "reverse-proxy", "https", "security-headers"],
    aliases: [
      "nginx 設定",
      "リバースプロキシ",
      "HTTPS 化",
      "セキュリティヘッダー",
      "SPA の配信",
      "Let's Encrypt",
    ],
    caution:
      "add_header は location に書くと外側から引き継がれないので、location ごとに書いている。CSP はアプリに合わせて調整する。http2 on は nginx 1.25.1 以上。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
    place: "/etc/nginx/conf.d/app.conf",
  },
  {
    main: "app.service",
    example: "app.example.md",
    title: "systemd のサービス定義（アプリの常駐・再起動・OS の保護機能）",
    purpose:
      "専用ユーザーで動かし、書き込み先の制限・権限の昇格禁止・カーネル設定の変更禁止・システムコールの制限などの保護を有効にし、異常終了時の再起動とグレースフルな停止を設定する。",
    area: "インフラ",
    tech: ["systemd", "Linux"],
    category: "Config",
    tags: ["systemd", "linux", "service", "hardening"],
    aliases: [
      "systemd",
      "サービス化",
      "常駐",
      "デーモン化",
      "VPS のデプロイ",
      "自動起動",
    ],
    caution:
      "書き込みは StateDirectory・LogsDirectory だけ。Node.js は MemoryDenyWriteExecute と両立しないので設定しない。systemd-analyze security で確認する。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
    place: "/etc/systemd/system/app.service",
  },
  {
    main: "pg-backup.sh",
    example: "pg-backup.example.md",
    title:
      "PostgreSQL のバックアップスクリプト（pg_dump・中身の検査・S3 へ保存・世代管理・復元の確認）",
    purpose:
      "pg_dump（カスタム形式）を作り、pg_restore --list で読めることを確かめ、SHA-256 と一緒に S3 互換ストレージへ保存し、保存期間を過ぎたものを消す。同時実行の防止・失敗時の後片付け・一時 DB への復元の確認つき。",
    area: "インフラ",
    tech: ["Bash", "PostgreSQL"],
    category: "Config",
    tags: ["backup", "postgresql", "shell", "s3"],
    aliases: [
      "バックアップ",
      "pg_dump",
      "DB のバックアップ",
      "リストア",
      "復元テスト",
      "世代管理",
    ],
    caution:
      "復元できることを定期的に確かめる（--verify-restore）。S3 側でもバージョニングと Object Lock を設定する。マネージド DB では自動バックアップと PITR を主にする。",
    verified:
      "bash -n の構文検査と、入力の誤り（未指定・不正なバケット名・保存日数）で DB に触る前に止まることをテストで確認済み。実際の DB・S3 での実行は未確認。",
  },
  {
    main: "terraform-state-backend.tf",
    example: "terraform-state-backend.example.md",
    title:
      "Terraform の state の置き場（S3・ネイティブロック・バージョニング・KMS・TLS 必須）",
    purpose:
      "state を置く S3 バケットを、バージョニング・KMS 暗号化・公開の遮断・TLS 以外の拒否・削除防止・古い版の削除つきで作る。ロックは S3 のネイティブロック（use_lockfile）で DynamoDB は不要。",
    area: "インフラ",
    tech: ["Terraform", "AWS"],
    category: "Config",
    tags: ["terraform", "iac", "aws", "state"],
    aliases: [
      "Terraform state",
      "tfstate",
      "リモートバックエンド",
      "state のロック",
      "S3 バックエンド",
    ],
    caution:
      "Terraform 1.10 以上。state には秘密が平文で入ることがあるので、読める人を絞る。",
    verified:
      "terraform fmt と構造・安全設定を静的テストで確認済み。terraform validate・実際の作成は未確認。",
  },
  {
    main: "aws-budget-alerts.tf",
    example: "aws-budget-alerts.example.md",
    title:
      "AWS の費用の見張り（月の予算の実績と予測・サービス別の予算・異常な支出の検知）",
    purpose:
      "月の予算の実績 80% / 100% と月末の予測 100%、サービス別の予算、Cost Anomaly Detection によるサービスごとの異常な支出を、メールと SNS（Slack 連携）へ通知する。",
    area: "インフラ",
    tech: ["Terraform", "AWS"],
    category: "Config",
    tags: ["terraform", "iac", "aws", "cost", "budget"],
    aliases: [
      "予算アラート",
      "AWS の費用",
      "コスト監視",
      "請求額の通知",
      "使いすぎ防止",
      "異常検知",
    ],
    caution:
      "通知には費用の確定の遅れがある。予算を超えても AWS は止めない。管理アカウントに作ると組織全体を見張れる。",
    verified:
      "terraform fmt と構造を静的テストで確認済み。terraform validate・実際の作成は未確認。",
  },
  {
    main: "prometheus-alerts.yml",
    example: "prometheus-alerts.example.md",
    title:
      "Prometheus のアラートルール（SLO のバーンレート・遅延・停止・再起動・ジョブ失敗・ディスク・証明書）",
    purpose:
      "エラー予算の消費速度（マルチウィンドウ）、p95 の遅延、ターゲットの停止、Pod の再起動の繰り返し、台数の不足、ジョブの失敗、メモリの上限、24 時間以内のディスク満杯、証明書の期限を、重要度（page / ticket）付きで。",
    area: "インフラ",
    tech: ["Prometheus"],
    category: "Config",
    tags: ["prometheus", "alerting", "slo", "monitoring"],
    aliases: [
      "アラートルール",
      "監視",
      "SLO",
      "エラー予算",
      "バーンレート",
      "Alertmanager",
    ],
    caution:
      "メトリクス名・ラベルは実際の exporter に合わせる。SLO の目標を変えたら式の値も変える。promtool check rules で確認する。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
  },
  {
    main: "otel-collector.yaml",
    example: "otel-collector.example.md",
    title:
      "OpenTelemetry Collector の設定（OTLP の受信・個人情報の削除・tail sampling・送信）",
    purpose:
      "OTLP でトレース・メトリクス・ログを受け、メモリの上限・秘密と個人情報の属性の削除 / ハッシュ化・URL のクエリの削除・環境名の付与・エラーと遅いトレースを残す tail sampling・まとめた送信（再試行とキュー）を行う。",
    area: "インフラ",
    tech: ["OpenTelemetry"],
    category: "Config",
    tags: ["opentelemetry", "otel", "observability", "tracing"],
    aliases: [
      "OpenTelemetry Collector",
      "OTel",
      "トレース",
      "可観測性",
      "オブザーバビリティ",
      "テレメトリ",
    ],
    caution:
      "contrib のディストリビューションが前提。版ごとに設定項目が変わるので、使う版で validate する。tail sampling を複数台にするなら trace ID で振り分ける。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
  },
  {
    main: "pre-commit-config.yaml",
    example: "pre-commit-config.example.md",
    title:
      "pre-commit の設定（秘密情報・大きなファイル・壊れた設定・書式の検査）",
    purpose:
      "コミットの前に、秘密情報（gitleaks・秘密鍵）・.env・大きなファイル・YAML / JSON / TOML の誤り・シェル・Terraform・Dockerfile の検査と、TypeScript の型検査を走らせる。",
    area: "インフラ",
    tech: ["pre-commit"],
    category: "Config",
    tags: ["pre-commit", "git-hooks", "secrets"],
    aliases: [
      "pre-commit",
      "コミット前チェック",
      "Git フック",
      "秘密情報の混入防止",
      "gitleaks",
    ],
    caution:
      "使わない言語のフックは消す。秘密を一度コミットしたらキーを無効化して作り直す。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
    place: ".pre-commit-config.yaml",
  },
  {
    main: "renovate.json",
    example: "renovate.example.md",
    title:
      "Renovate の設定（依存関係の自動更新・まとめ・自動マージ・脆弱性はすぐ）",
    purpose:
      "週の初めにまとめて更新の PR を作り、開発用の非メジャー更新だけ自動マージ、本番のメジャー更新はレビュー必須、Actions はハッシュ、Docker はダイジェストで固定、公開直後の版は 3 日待ち、脆弱性の修正はすぐ。",
    area: "インフラ",
    tech: ["Renovate", "GitHub"],
    category: "Config",
    tags: ["renovate", "dependencies", "automation"],
    aliases: [
      "Renovate",
      "依存関係の更新",
      "自動アップデート",
      "ライブラリの更新",
      "Dependabot の代わり",
    ],
    caution:
      "自動マージは CI が必須チェックのブランチでだけ有効にする。Dependabot と同時に使わない。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
    place: "renovate.json",
  },
  {
    main: "security-scan.yml",
    example: "security-scan.example.md",
    title: "GitHub Actions: セキュリティの自動検査（CodeQL・Trivy・Gitleaks）",
    purpose:
      "CodeQL でコードの脆弱性、Trivy で依存関係・設定ファイル・ビルドしたイメージの脆弱性（修正のある重大・高で失敗）、Gitleaks で履歴を含めた秘密情報の混入を調べ、結果を SARIF で Security タブへ送る。",
    area: "インフラ",
    tech: ["GitHub Actions"],
    category: "Config",
    tags: ["security", "codeql", "trivy", "github-actions"],
    aliases: [
      "CodeQL",
      "Trivy",
      "脆弱性スキャン",
      "コンテナスキャン",
      "秘密情報の検出",
      "SAST",
    ],
    caution:
      "非公開リポジトリで Security タブに出すには GitHub Advanced Security が必要。誤検知は理由と期限を書いて除外する。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
    place: ".github/workflows/security-scan.yml",
  },
  {
    main: "cloud-init.yaml",
    example: "cloud-init.example.md",
    title:
      "cloud-init による Ubuntu サーバーの初期設定（鍵だけの SSH・ファイアウォール・fail2ban・自動更新）",
    purpose:
      "作業用ユーザー（SSH 鍵だけ）を作り、root とパスワードのログインを禁止、ufw は SSH・HTTP・HTTPS だけ、fail2ban、セキュリティ更新の自動適用と夜間の再起動、カーネルのネットワーク設定の強化、日本時間。",
    area: "インフラ",
    tech: ["cloud-init", "Linux"],
    category: "Config",
    tags: ["cloud-init", "server", "hardening", "ubuntu"],
    aliases: [
      "cloud-init",
      "サーバーの初期設定",
      "VPS の設定",
      "SSH の強化",
      "ファイアウォール",
      "user-data",
    ],
    caution:
      "最初の起動でだけ動く。クラウドのファイアウォールでも SSH の接続元を絞る。公開鍵を自分のものに置き換える。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
  },
  {
    main: "devcontainer.json",
    example: "devcontainer.example.md",
    title: "Dev Container の設定（Node.js と PostgreSQL の開発環境をそろえる）",
    purpose:
      "docker-compose の開発用構成で、同じ版の Node.js・GitHub CLI・拡張機能・ポートの転送・初回の npm ci とマイグレーションを、VS Code と Codespaces でそろえる。",
    area: "インフラ",
    tech: ["Dev Containers", "Docker"],
    category: "Config",
    tags: ["devcontainer", "docker", "development-environment"],
    aliases: [
      "Dev Container",
      "開発環境",
      "Codespaces",
      "環境構築",
      "新人の立ち上げ",
    ],
    caution:
      "秘密は書かない（Codespaces secrets か .env）。service 名は compose に合わせる。",
    verified:
      "構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。",
    place: ".devcontainer/devcontainer.json",
  },
  {
    main: "k6-load-test.js",
    example: "k6-load-test.example.md",
    title: "k6 の負荷試験（段階的な同時利用者・しきい値・閲覧から注文の流れ）",
    purpose:
      "一覧 → 詳細 → 注文（冪等キー付き）の流れを、20 → 100 → 200 人の段階で試し、p95 / p99・失敗率・注文 API の遅延のしきい値を外れたら終了コード 1（失敗が多ければ途中で打ち切り）。",
    area: "インフラ",
    tech: ["k6", "JavaScript"],
    category: "Config",
    tags: ["k6", "load-testing", "performance"],
    aliases: ["負荷試験", "性能試験", "k6", "ロードテスト", "ストレステスト"],
    caution:
      "本番では実行しない。外部へ届く処理はテスト用の宛先にする。実行するマシンの負荷も確認する。",
    verified:
      "JavaScript として解析でき、しきい値と設定を静的テストで確認済み。実際の負荷試験は未実施。",
  },
];

const dir = join(projectRoot, "scripts/catalog/scaffold-library");
const langOf = (n: string): string =>
  /^Dockerfile/.test(n)
    ? "docker"
    : /\.tsx$/.test(n)
      ? "tsx"
      : /\.ts$/.test(n)
        ? "typescript"
        : /\.sql$/.test(n)
          ? "sql"
          : /\.ya?ml$/.test(n)
            ? "yaml"
            : /\.toml$/.test(n)
              ? "toml"
              : /\.py$/.test(n)
                ? "python"
                : /\.md$/.test(n)
                  ? "markdown"
                  : /\.tf$/.test(n)
                    ? "hcl"
                    : /\.sh$/.test(n)
                      ? "bash"
                      : /\.json$/.test(n)
                        ? "json"
                        : /\.js$/.test(n)
                          ? "javascript"
                          : /\.conf$/.test(n)
                            ? "nginx"
                            : /\.(service|timer)$/.test(n)
                              ? "ini"
                              : "text";
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Map(
  existing.map((s) => [String(s.source?.path ?? ""), s]),
);
const importDeps = (imports: string[]): Dep[] =>
  [
    ...new Set(
      imports
        .filter((x) => !x.startsWith("."))
        .map((x) =>
          x.startsWith("node:")
            ? x.slice(5).split("/")[0]!
            : x.startsWith("@")
              ? x.split("/").slice(0, 2).join("/")
              : x.split("/")[0]!,
        ),
    ),
  ].map((name) => ({
    name,
    kind: "builtin" as const,
    notes: "標準ライブラリ。",
  }));

const now = new Date().toISOString();
let added = 0,
  updated = 0;
for (const s of SPECS) {
  const rel = `scripts/catalog/scaffold-library/${s.main}`;
  const prev = bySource.get(rel);
  const read = async (f: string) =>
    (await readFile(join(dir, f), "utf8")).replace(/\r\n/g, "\n");
  const impl = {
    name: s.main,
    language: langOf(s.main),
    code: await read(s.main),
    role: "implementation" as const,
  };
  const extras = await Promise.all(
    (s.extra ?? []).map(async (n) => ({
      name: n,
      language: langOf(n),
      code: await read(n),
      role: "implementation" as const,
    })),
  );
  const ext =
    s.example.slice(s.example.indexOf(".example") + ".example".length) || ".md";
  const example = {
    name: `example${ext}`,
    language: langOf(`x${ext}`),
    code: await read(s.example),
    role: "example" as const,
  };
  const analyzed = analyzeFiles([impl, ...extras]);
  const usesSqlite = analyzed.imports.includes("node:sqlite");
  const sqliteRequirement =
    "Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。";
  const deps = s.deps ?? importDeps(analyzed.imports);
  const isTs = /\.tsx?$/.test(s.main);
  const snippet = normalizeSnippet({
    schemaVersion: 2,
    id: prev?.id ?? randomUUID(),
    title: s.title,
    description: [
      s.purpose,
      `前提・注意: ${s.caution}`,
      usesSqlite
        ? `動作環境: ${sqliteRequirement}`
        : isTs && !s.deps && s.runtime !== "node"
          ? `動作環境: ${WEB}`
          : s.runtime === "node"
            ? "動作環境: Node.js 20 以上。"
            : s.place
              ? `配置先: ${s.place}`
              : "",
      `検証: ${s.verified}`,
      "出典: 本リポジトリで作成（scripts/catalog/scaffold-library）。",
    ]
      .filter(Boolean)
      .join("\n"),
    technologies: s.tech,
    category: s.category,
    tags: [s.area, ...s.tags, "authored", "scaffold"],
    files: [impl, ...extras, example],
    favorite: prev?.favorite ?? false,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
    revision: prev ? prev.revision + 1 : 1,
    reuse: {
      status: "ready",
      purpose: s.purpose,
      useCases: [`${s.title}が必要な案件の立ち上げで。`, s.purpose],
      notFor: [
        "内容を確認せずそのまま本番へ適用すること",
        "実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え",
      ],
      aliases: [s.main, s.area, ...s.aliases, ...s.tags],
      runtime: s.runtime && s.runtime !== "unknown" ? s.runtime : "universal",
      ssr: "compatible",
      dependencies: deps.map((d) => ({
        name: d.name,
        range: null as string | null,
        kind: d.kind,
        notes: d.notes,
      })),
      requirements: [
        ...(usesSqlite ? [sqliteRequirement] : []),
        s.place ? `配置先: ${s.place}` : "対象プロジェクトに合わせて配置する。",
        isTs ? "TypeScript（strict）。" : "対象ツールのバージョンを確認する。",
      ],
      exports: analyzed.exports,
      exampleFiles: [example.name],
      steps: [
        "対象プロジェクトの規約・既存の構成を確認する。",
        `実装ファイル ${[impl, ...extras].map((f) => f.name).join("、")} を配置する${s.place ? `（${s.place}）` : ""}。`,
        `${example.name} を参考に組み込む。`,
        "前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。",
      ],
      adaptations: [
        "名前・パス・ポート・バージョンを対象プロジェクトに合わせる。",
        "ログ・環境変数・認証の方式を既存の設計に合わせる。",
      ],
      invariants: [
        "セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。",
      ],
      limitations: [s.caution, s.verified],
      checks: [
        "対象プロジェクトのビルド・型検査・テストを実行する。",
        `${example.name} の内容を実際に試す。`,
        "本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。",
      ],
    },
    source: {
      path: rel,
      commit: null,
      sha256: createHash("sha256")
        .update([impl, ...extras].map((f) => f.code).join("\n"))
        .digest("hex"),
      modified: false,
    },
    provenance: [impl, ...extras].map((f) => ({
      file: f.name,
      path: `scripts/catalog/scaffold-library/${f.name}`,
      commit: null,
      note: "本リポジトリで作成。",
    })),
  });
  if (sameAuthored(prev, snippet)) continue;
  await store.write(keepVerification(prev, snippet));
  if (prev) updated++;
  else added++;
}
console.log(`updated ${updated}, registered ${added} scaffold snippets`);
