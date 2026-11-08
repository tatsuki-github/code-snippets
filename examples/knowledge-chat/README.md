# knowledge-chat(社内ナレッジ検索チャット)

Wantedly の募集(チャットサービス企業の新規事業・LLM×検索/生成)をもとにした、8 本目のダミー案件。**API とテスト**まで。
経緯・要件対応表・見積・見つかった不足は [docs/案件概要.md](docs/案件概要.md)。

- 取り込みと回答: `src/knowledge.ts`(分割 → 埋め込み → MMR 検索 → 引用つき回答 → 出力検査)
- API: `src/app.ts`(認証・テナント解決・文書・質問・利用量)
- テナント分離: `src/lib/multiTenant.ts` + `src/lib/sqliteTenantAdapter.ts` + SQL の条件の二重化
- 埋め込み・LLM は注入式(テストは `test/helpers.ts` の偽物)

## 動かす

```bash
npm ci
npm test         # 18 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ANTHROPIC_API_KEY=... EMBEDDING_API_URL=... EMBEDDING_API_KEY=... \
  PRICE_INPUT_PER_MTOK=... PRICE_OUTPUT_PER_MTOK=... ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

単価は最新の料金表から設定します(コードに固定していません)。

## 使い方(API の流れ)
1. 管理者: `POST /api/documents`(文書登録)、`POST /api/members`(メンバー追加)
2. 全員: `POST /api/ask`(質問)。隔離された文書は管理者が `POST /api/documents/:id/approve` で承認するまで使われない
3. 管理者: `GET /api/usage?month=2026-11`(利用量・費用)

## 未実装・制約
- フロントエンド(Next.js)は未作成。Qdrant 未使用(インメモリ索引。数千チャンクまで)
- 実際の埋め込み API・Claude API には接続していません(テストは偽物)。検索品質は評価セットで別途測ること
