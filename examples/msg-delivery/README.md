# msg-delivery(メッセージ配信の管理 SaaS)

Relance の「アドテク・マーケティングプロダクト新規開発フルスタックエンジニア」の案件例をもとにした、13 本目のダミー案件。**API とテスト**まで(管理画面・配信サーバーは未作成)。
経緯・要件対応表・見積・見つかった不足は [docs/案件概要.md](docs/案件概要.md)。

- 二要素認証(TOTP・リカバリーコード): `src/mfa.ts`
- 組織・権限・招待・ポップアップ・SDK の判定・Webhook 集計: `src/delivery.ts`
- 招待リンクの保存先(`magicLink` の `MagicStore`)とユーザーの作成: `src/repos.ts`
- API: `src/app.ts`

## 動かす

```bash
npm ci
npm test         # 29 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) FIELD_KEY=$(openssl rand -base64 32) BASE_URL=https://app.example.com node dist/server.js
```

`FIELD_KEY`(TOTP の秘密鍵・チャネルシークレットの暗号化鍵)は DB とは別の場所で管理し、紛失すると復号できません。

## 使い方(API の流れ)
1. `POST /api/signup`(組織とオーナーを作成)→ `POST /api/mfa/setup` → `POST /api/mfa/enable`(リカバリーコードを控える)
2. `POST /api/accounts`(配信アカウント。SDK キーが発行される)、`POST /api/invitations`(メンバーの招待。メールのリンクから `POST /api/invitations/accept`)
3. `POST /api/accounts/:id/popups` → `.../activate`(MFA 有効の管理者/オーナー)
4. サイト側の SDK: `GET /sdk/<キー>/popup?url=...&visitor=...` → 表示したら `POST /sdk/<キー>/impressions`
5. メッセージ基盤の Webhook 送信先: `POST /webhooks/messages/<キー>`(署名: チャネルシークレット)。集計は `GET /api/accounts/:id/stats`

## 未実装・制約
- メール送信(`emails` 表に積むだけ)、管理画面、SDK の JavaScript、配信サーバー(大量送信・リッチメニュー・決済)は未実装
- 表示の記録はサーバー側の履歴で頻度を守る(利用者の端末では消せない)。大量のアクセスでは別のストアを推奨
