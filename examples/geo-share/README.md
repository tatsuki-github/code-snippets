# geo-share(空間情報の共有)

IT求人ナビの「GIS空間情報共有プラットフォーム開発」の案件例をもとにした、9 本目のダミー案件。**API とテスト**まで(地図画面・PostGIS は未作成)。
経緯・要件対応表・見積・見つかった不足は [docs/案件概要.md](docs/案件概要.md)。

- 図形と空間検索: `src/layers.ts`(権限・取り込み・範囲/半径/包含の検索・共有リンク・履歴)
- API とクエリの検証: `src/app.ts`(`parseQuery`)
- 空間計算: `src/lib/geoJson.ts`(MCP 経由で取得したスニペット)
- 履歴: `db/audit_log.sql` のトリガー(`features` の変更を追記専用で記録)

## 動かす

```bash
npm ci
npm test         # 20 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 管理者: `POST /api/users` でユーザー作成
2. 利用者: `POST /api/layers` → `POST /api/layers/:id/import`(GeoJSON の FeatureCollection)
3. 検索: `GET /api/layers/:id/features?bbox=西,南,東,北` / `?near=経度,緯度&radius=m` / `?contains=経度,緯度`
4. 共有: `POST /api/layers/:id/shares`(viewer/editor)、`POST /api/layers/:id/links`(ログイン不要の閲覧リンク)
5. 更新: `PATCH /api/features/:id`(`version` 必須。古いと 409)、履歴は `GET /api/features/:id/history`

## 未実装・制約
- 日付変更線をまたぐ範囲、座標系の変換(WGS84 前提)、Shapefile 等の他形式は未対応
- 1 回の検索で走査する行は 2 万件まで(超えると範囲を狭めるよう 422)。大規模データは PostGIS へ
