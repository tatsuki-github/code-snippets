# プロジェクト名

一行でこのシステムが何をするものかを書く。

## 概要
- 目的・利用者:
- 主な機能:
- 本番 URL / 管理画面 URL:

## 構成
```
フロントエンド（React + Vite）→ API（Cloudflare Workers / Node.js）→ DB（PostgreSQL）
                                   └→ 外部サービス（Stripe / メール / LINE）
```
- ディレクトリ構成: `frontend/` 画面、`backend/` API、`docs/` 設計資料

## セットアップ
前提: Node.js 22 以上、Docker（任意）

```bash
git clone <repo-url>
cd <project>
cp .env.example .env     # 値を設定する（下記の環境変数を参照）
npm ci
npm run dev
```

## 環境変数
| 名前 | 必須 | 説明 | 例 |
|------|:----:|------|----|
| `DATABASE_URL` | ○ | DB 接続文字列 | `postgres://app:****@localhost:5432/app` |
| `JWT_SECRET` | ○ | 署名鍵（32 バイト以上の乱数） | `openssl rand -base64 48` で生成 |
| `STRIPE_SECRET_KEY` | | 決済を使う場合 | `sk_test_...` |

秘密情報は Git に含めない。本番の値は <保管場所（例: シークレットマネージャー）> にある。

## コマンド
| コマンド | 内容 |
|----------|------|
| `npm run dev` | 開発サーバー起動 |
| `npm test` | テスト実行 |
| `npm run lint` / `npx tsc --noEmit` | 静的解析 / 型検査 |
| `npm run build` | 本番ビルド |

## デプロイ
- 本番: `main` ブランチへのマージで自動デプロイ（GitHub Actions）
- 手動: `npx wrangler deploy`
- ロールバック: <手順（直前のリリースタグを再デプロイ 等）>

## 運用
- ログ: <場所／確認方法>
- 監視・アラート: <ツール／通知先>
- バックアップ: <頻度／復元手順へのリンク>
- 定期ジョブ: <名前／スケジュール／失敗時の対応>

## 障害時の対応
1. 影響範囲を確認する（ステータスページ／エラー通知）
2. 直近のデプロイが原因ならロールバックする
3. 原因調査は <ログ／トレース> から。連絡先: <担当者・連絡手段>

## ライセンス・権利
- 著作権の帰属: <契約に従う>
- 使用 OSS のライセンス一覧: `docs/licenses.md`
