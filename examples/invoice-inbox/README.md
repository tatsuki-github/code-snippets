# invoice-inbox(AI 請求書受領・イベントソーシング)

PE-BANK の「AIバックオフィスSaaS開発」(CQRS・Event Sourcing が必須)の案件例をもとにした、14 本目のダミー案件。**API とテスト**まで(画面は未作成)。
経緯・要件対応表・見積・見つかった不足は [docs/案件概要.md](docs/案件概要.md)。

- 集約(状態の求め方)・遷移表・警告の検査: `src/domain.ts`
- コマンドと参照用の表(プロジェクション): `src/service.ts`
- 保存層: `src/lib/eventStore.ts`(MCP で取得したスニペット)
- API: `src/app.ts`(取り込みは本文がファイルのバイト列)

## 動かす

```bash
npm ci
npm test         # 21 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ANTHROPIC_API_KEY=... ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 事務担当(clerk): `POST /api/invoices`(PDF/画像をそのまま送る。`X-File-Name`、`Idempotency-Key` 推奨)→ `POST /api/invoices/:id/extract`(AI 読み取り)→ 必要なら `PATCH .../fields`(`version` 必須)→ `POST .../submit`
2. 承認者(approver): `POST .../approve` または `.../reject`(理由)
3. 経理(accounting): `POST .../schedule`(支払予定日)→ `POST .../pay`
4. 参照: `GET /api/invoices`(状態・取引先で絞り込み)、`GET /api/invoices/:id/events`(監査証跡)、`GET /api/reports/payables?month=2026-12&format=csv`
5. 運営(admin): `POST /api/admin/rebuild-projections`(参照用の表を作り直す)、`POST .../void`(取り消し)

## 未実装・制約
- 画面、会計システムへの仕訳連携、通知(承認依頼のメール)、イベントの形の変更(アップキャスト)の仕組みは未実装
- 個人情報をイベントに入れない設計にしてください(イベントは削除できません)
- 参照用の表は追記の直後に同期で更新しています。負荷が高い場合は別ワーカーで非同期に更新(`store.project` を定期実行)
