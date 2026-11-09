# vessel-tracking(船舶の位置情報: GPS の跳びの除去・停泊と航行・港への入出域と滞在・到着の見積り)

Offers の「プロダクト技術責任者(海洋データ)」(募集の例)をもとにした、62 本目のダミー案件。**API とテスト**まで(AIS の受信・地図・航路計画は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 船・ゾーン・位置・軌跡・入出港・到着の見積り: `src/service.ts`
- 軌跡の処理: `src/lib/trackEvents.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/vessels`・`POST /api/zones`(管理者)→ `POST /api/vessels/:id/positions`(positions: t・lat・lon)
2. `GET /api/vessels/:id/track`・`/visits`(from・to・minDwellMin)
3. `GET /api/zones/:id/vessels`(いまの在港船)、`GET /api/vessels/:id/eta?zoneId=`

## 未実装・制約
- AIS の受信・地図・航路・潮汐・多角形のゾーン・大量データ向けの保存は未実装
- ロール: admin(船・ゾーン)・analyst(位置の登録・参照)
