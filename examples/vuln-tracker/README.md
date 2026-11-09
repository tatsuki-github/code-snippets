# vuln-tracker(脆弱性管理: スキャン結果の取り込み・深刻度に応じた対応期限・リスクの受容)

TechReach の「脆弱性管理SaaSのWebアプリ開発支援」と ZOOA の「脆弱性管理/サービスの提案/事業化推進支援」(どちらも案件一覧の題名)をもとにした、30 本目のダミー案件。**API とテスト**まで(画面・通知・スキャナとの連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 資産・取り込み・対応・ダッシュボード: `src/service.ts`
- 深刻度の計算: `src/lib/cvss.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/assets` → `POST /api/assets/:id/scans`(スキャン結果。fullScan で消えたものを修正済みに)
2. `GET /api/findings`(.csv)・`GET /api/dashboard`
3. `POST /api/findings/:id/start|fix|dismiss|accept`

## 未実装・制約
- 画面・期限前の通知・スキャナや NVD との連携は未実装
- CVSS の時間的・環境評価、悪用の有無(EPSS・KEV)による優先度は未対応
- パッケージのバージョン範囲との照合(SBOM)は含めていない
