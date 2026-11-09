# matching-reco(マッチングのおすすめ: 希望条件・必須条件・双方向の相性・多様性・ブロック)

GEECHS の「マッチングサービス向けレコメンドシステムおよび機械学習開発」(案件の例)をもとにした、67 本目のダミー案件。**API とテスト**まで(機械学習・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- プロフィール・おすすめ・いいね・パス・ブロック: `src/service.ts`
- 相性スコアと並べ替え: `src/lib/matchScore.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 8 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `PUT /api/profile`(displayName・attrs・prefs・visible)
2. `GET /api/recommendations?limit=10`
3. `POST /api/likes`・`POST /api/passes`・`POST /api/blocks`、`GET /api/matches`

## 未実装・制約
- 機械学習・特徴量・A/B テスト・通報・本人確認・画面は未実装
- 公開してよい属性は `PUBLIC_FIELDS`(年齢・地域・趣味・職業)だけ
- ロール: admin・member(会員は自分のプロフィールだけを操作)
