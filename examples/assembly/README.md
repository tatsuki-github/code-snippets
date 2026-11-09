# assembly(組合の総会: 招集・議決権行使書・定足数と決議の判定)

The Forward の「組合向け管理システム開発」(案件一覧の題名)をもとにした、26 本目のダミー案件。**API とテスト**まで(画面・電子投票・議事録の作成は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 総会・議案・議決権の行使・閉会: `src/service.ts`
- 決議の判定: `src/lib/quorumVote.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 5 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/members`(組合員) → `POST /api/assemblies` → `POST /api/assemblies/:id/agenda`
2. `POST /api/assemblies/:id/notify`(招集通知) → `POST /api/assemblies/:id/ballots`(議決権の行使)
3. `POST /api/assemblies/:id/close` → `GET /api/assemblies/:id/results`(.csv)

## 未実装・制約
- 画面・電子投票の本人確認・招集通知の送信・議事録は未実装
- 役員選任(累積投票など 1 人 1 票でない議案)・議長の裁決権・代理人の資格の確認は未対応
- 共有名義の議決権のまとめ方は呼び出し側
