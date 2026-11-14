---
name: app-builder
description: 「業務システム／社内ツール／管理画面／Webアプリ／API／CLIツール／バッチ・自動化／Bot／デスクトップアプリ／データ処理を作って」という依頼で使う。要件を種類に分け、code-snippets カタログの appRuntime（仕様から動く業務システム）と既存部品を組み合わせて構築し、検証・納品まで進める。
---

# アプリ・システムを作る手順

「PC でできることは何でも」という依頼は、**1 つの部品では実現できない**。代わりに、依頼を種類に分け、種類ごとに最短の作り方（部品・生成・手書き）を選び、必ず動かして確かめる。できないことは最初に伝える（末尾の「限界」）。

## 1. 要件を決める（聞くのは 5 点まで。答えがなければ既定で進め、仮置きを報告する）

1. 誰が・何のために使うか（利用者の種類と人数。ここから役割＝権限が決まる）
2. 扱うデータ（種類・項目・どれが必須か・つながり。例: 商品 → 仕入先）
3. 必要な操作（登録・検索・更新・削除・CSV 出力・承認・通知・外部連携・帳票）
4. 動かす場所（自分の PC / 社内サーバー / クラウド。インターネットに公開するか）
5. 守るもの（個人情報・金額・社外秘。ある場合は暗号化・監査ログ・バックアップを要件に入れる）

## 2. 種類を選ぶ

| 作りたいもの | 作り方 |
|---|---|
| データを登録・検索・更新・承認する業務システム（在庫・顧客・案件・予約・購買申請・稟議・経費・休暇・備品・台帳・問い合わせ） | **`appRuntime`**。仕様（データ・項目・役割・承認フロー・通知・添付）を書くだけで、ログイン・権限・DB・API・管理画面・ファイル添付・通知・承認フロー・監査ログ・CSV が動く。下の「3」へ |
| 上記 + 独自の業務ルール（在庫の引当・計算項目・集計・帳票・外部連携） | `appRuntime` を土台にし、`authenticate` / `can` を使った独自のルートを外側に足す（「4」）。ルールの部分は純粋な関数にして単体テストを書く |
| JSON API だけのバックエンド | `httpApp`（HTTP API の最小フレームワーク）・`crudResource`・`authApi`・入力検証・API ミドルウェア集・`apiTestKit` |
| コマンドラインツール・変換ツール | `cliArgs`（引数解析・サブコマンド・終了コード）・`csv`・Excel の読み書き。`scripts/new-example.mjs --tool` で雛形 |
| CSV / Excel の取り込み・変換・集計 | CSV の読み書き（Shift_JIS 対応）・Excel の読み書き・Excel / CSV 一括取り込みの下ごしらえ（行エラーの集約） |
| 定期実行・バッチ・ジョブ | cron 式のパース・インメモリジョブキュー（並列数・再試行）。**同じ入力で再実行しても結果が変わらない**ように作る（実行キー・MERGE） |
| 通知・Bot（メール・Slack・LINE・Chatwork・Teams） | メール送信の安全な土台・Slack 通知と Block Kit・LINE Bot・Webhook 署名検証・Webhook 配信 |
| Web からのデータ収集 | スクレイピング基盤（robots.txt・丁寧な取得）。規約と robots を確認してから使う |
| ホームページ・LP・ブログ | `siteBuilder`（`site-builder` スキル） |
| デスクトップアプリ | 画面は `appRuntime` の管理画面（またはブラウザ UI）をローカルで起動し、Electron / Tauri のウィンドウで包む。署名・インストーラー・自動更新は利用先の環境で行う |
| PC 操作の自動化（ブラウザ・ファイル） | ブラウザは Playwright。ファイル監視・OS の操作は Node.js / Python の標準機能で書き、dry-run（実行せず予定だけ表示）を必ず付ける。デスクトップアプリの画面操作は `computer-use` を使う（環境による） |
| データ基盤（Databricks・Delta Lake） | Databricks の部品群 |
| 生成 AI を使う機能 | `claude-api` スキル。承認・監査・失敗時の再実行の部品と組み合わせる |

該当する部品がなければ無理に当てはめず、利用先で書く。`search_snippets` の `match.confidence` が `low` の結果は採用しない。

## 3. appRuntime で業務システムを作る

1. `search_snippets` →「業務システムの生成実行」→ `get_integration_bundle` → `get_snippet_files`（fingerprint 指定）。`appRuntime.ts` `appSpec.ts` `appUi.ts` を `src/app/` へ、`example.ts` を `src/main.ts` にして、**仕様だけ書き換える**。
2. 仕様の書き方
   - データ名・項目名は英小文字・数字・`_`。`label` に日本語の表示名。
   - 型: `text` `longtext` `int` `number` `bool` `date` `email` `enum`（`options`）`ref`（`ref: '参照先'`）。必須は `required`、重複不可は `unique`、範囲は `min` / `max` / `maxLength`、初期値は `default`。
   - `ref` の参照先は先に定義する（商品より先に仕入先）。参照先の表示名は `display`（既定は最初の text 項目）。
   - 役割（`roles`）は最小権限で作る。省略時は admin / editor / viewer。例: 倉庫担当 = `{ item: ['read','update'], supplier: ['read'] }`。
   - **添付**: データに `attachments: true`（または `{ maxBytes, maxFiles, extensions }`）。種類は pdf・画像・txt・csv・Office 文書・zip だけ（html・svg・実行ファイルは不可）。添付できるのは「更新できる役割」、見られるのは「読める役割」。
   - **承認フロー**: 状態の項目（enum）を決め、`workflow: { field, initial, transitions, locked }`。遷移ごとに `from` `to` `roles`、必要なら `approvals`（別々の何人が承認すれば動くか）・`notSelf`（作成者本人は不可）・`comment`（none / optional / required）。`locked` の状態は確定（更新・削除・添付の変更が不可）。遷移を実行する役割にも、そのデータの `read` が必要。
   - **通知**: `notify: [{ on: 'create' | 'update' | 'delete' | 'transition:<遷移名>', to: ['役割名' | 'creator'], message: '{{actor}} が「{{title}}」を申請' }]`。操作した本人には送らない。通知を受ける役割も `read` が必要（件名が漏れないように検証で強制される）。
   - 「なぜその項目が必要か」を依頼から説明できない項目は足さない。足りなければ後から項目を追加できる（ADD COLUMN は自動）。
3. 起動の前に環境変数を決める: `APP_SECRET`（`openssl rand -hex 32`）・`ADMIN_PASSWORD`（初回のみ）・`DB_PATH`・`PORT`・`BASE_URL`（通知のリンク用）。秘密はコードに書かない。
   - 添付があるなら、サーバーの接続部分は `app.maxBodyBytes` まで読み込む（`example.ts` のとおり）。リバースプロキシのリクエスト上限（nginx の `client_max_body_size` など）も合わせる。
   - 通知をメール・Slack へも送るなら `deliver` を書き（投げたら失敗として再試行される。HTML メールにするなら本文を必ずエスケープ）、`flushOutbox()` を数十秒ごとに呼ぶ。`deliver` を渡さなければ画面の通知だけになる。
4. **利用者の管理**: 最初の `admin` で入り、`/app/users`（管理者の役割だけ）から追加する。パスワードを決めて渡す（本人は最初のログインで変更を求められる）か、メールアドレスを入れて「招待メール」にする（本人がリンクから設定）。役割の変更・無効化（削除はしない）・一時パスワードの設定・再設定メールの送信もここから。自分自身の役割変更・無効化と最後の管理者の無効化はできない。コードから足すなら `addUser(ユーザー名, パスワード, 役割, メール, { mustChange: true })`。
   - **パスワード再設定**（ログイン画面の「パスワードを忘れた方」・招待メール）は、`baseUrl`（https）と `deliver` の**両方**があるときだけ有効。リンクのトークンは `deliver` に渡るので、ログに出さず本文に入れて送るだけにする（送信後は DB のリンクも消える）。有効期限は再設定 30 分・招待 72 時間、1 回限り。
   - 本人は `/app/password` でいつでも変更できる（変更するとほかの端末のログインは解除）。パスワードは 10〜200 文字で、ユーザー名と同じ・よくある値・同じ文字の繰り返しは不可。
   - 初期の `admin`（`ADMIN_PASSWORD`）は、運用を始める前に必ず `/app/password` で変更する。
   役割ごとに「できること／できないこと」を画面で確かめる。承認フローは **作成者・承認者 2 人以上・権限のない人** の 3 種類で、申請 → 承認 → 確定 → 変更不可 まで通す。
5. 同梱テストを実行し、追加した独自の処理にもテストを書く。ブラウザで 登録 → 一覧 → 編集 → 古い画面での上書き（409）→ 添付 → 申請・承認 → 通知 → 削除 → CSV を通す。

## 4. 仕様で表せない処理を足す（計算項目・集計・帳票・外部連携など）

```ts
const app = createApp({ spec, db, secret, adminPassword });
export async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === '/api/orders/ship' && req.method === 'POST') {
    const user = app.authenticate(req);                       // 未ログインは null → 401
    if (!user) return Response.json({ error: { code: 'unauthorized' } }, { status: 401 });
    if (req.headers.get('x-csrf-token') !== user.csrf) return Response.json({ error: { code: 'csrf' } }, { status: 403 });
    if (!app.can(user.role, 'order', 'update')) return Response.json({ error: { code: 'forbidden' } }, { status: 403 });
    // …業務ルール（在庫が足りるか等）は純粋な関数に切り出して、トランザクションの中で実行する
  }
  return app.handle(req);
}
```

- 独自の処理でも、ログイン・CSRF・権限・監査ログ（`audit` テーブルへ追記）を省かない。
- 金額・在庫・日付の計算は、カタログの該当部品（金額・日本向け）を使う。

## 5. 納品前の確認

- [ ] 要件の各操作を、役割ごとに画面で確かめた（許可されない操作が 403 になる）
- [ ] 同梱テストと独自のテストが通る。`tsc` が通る
- [ ] 秘密・パスワードがコード・ログ・リポジトリにない。初期の admin パスワードを変更した
- [ ] HTTPS の背後で `secureCookie: true`。DB ファイルのバックアップと復元を一度試した
- [ ] 個人情報を扱う項目・添付は暗号化の部品を使った（`appRuntime` は項目も添付も暗号化しない）
- [ ] 添付の保存先（SQLite）の容量とバックアップを見積もった。ウイルス検査が必要な運用なら、別途行う
- [ ] 運用手順書・納品前セキュリティチェックリストを（カタログのテンプレートから）作った

## 限界（依頼者へ最初に伝える）

- `appRuntime` は **1 台の SQLite・1 組織**。複数台・大規模・複数組織・多要素認証・SSO（外部の ID 基盤との連携）は別途作る。ユーザー管理ができるのは `admin` の役割だけ（細かい委任はない）。
- 添付は SQLite に保存する（大量・大容量はオブジェクトストレージへ）。ウイルス検査・縮小・プレビュー・版管理はない。
- 承認フローは直列の遷移のみ（並列承認・条件分岐・期限・代理承認はない）。通知の実際の送信（メール・Slack）は `deliver` に自分で書く。
- 「PC でできること何でも」には、OS の操作・GUI アプリの操作・専用ハードウェア・ライセンスの要るソフト・ネットワークの制限された環境が含まれる。これらは **実行環境の権限と制限の範囲** でしかできず、できない場合は理由と代わりの方法を示す。
- 破壊的な操作（削除・上書き・送信・課金・外部への公開）は、実行前に内容を示して確認を取る。dry-run を先に行う。
- 法令・契約・医療・金融などの判断は利用先の責任者が確認する。
