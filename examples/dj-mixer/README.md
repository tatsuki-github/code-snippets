# dj-mixer(DJ の曲ライブラリ: Camelot キー・テンポ合わせ・次にかける曲・セットの並べ替え)

GEECHS の「DJアプリケーションのアーキテクチャ改善プロジェクト」(案件の例)をもとにした、63 本目のダミー案件。**API とテスト**まで(iOS アプリ本体・音声解析は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 曲・取り込み・選曲・セット: `src/service.ts`
- 相性の計算: `src/lib/harmonicMix.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/tracks`、`POST /api/tracks/import`(csv: title,artist,bpm,key,energy,duration)
2. `GET /api/tracks?bpmMin=&bpmMax=&key=`、`GET /api/tracks/:id/next`(limit・maxPitchPct)
3. `POST /api/sets/plan`(trackIds・startId)→ `POST /api/sets`、`GET /api/sets/:id`

## 未実装・制約
- iOS アプリ・音声の解析・ストリーミング連携・同期は未実装
- ロール: admin(全セットの閲覧)・dj(曲・セット)
