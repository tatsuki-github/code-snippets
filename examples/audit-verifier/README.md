# audit-verifier(監査手続検証エンジン)

比較ビズ案件 992884(監査手続検証エンジンの RFP)をもとにした、6 本目のダミー案件。**P0(最小判定実装)に相当する範囲**を、
このリポジトリの MCP スニペットだけで組み立てた。経緯・要件対応表・見積・リスクは [docs/案件概要.md](docs/案件概要.md)。

- 判定カーネル: `src/kernel/kernel.ts`(純粋。時刻・乱数・外部通信なし)+ `src/lib/ruleExpr.ts`(確定/未確定/欠損の 3 値論理)
- ルールはデータ: `src/rules/loanExistence.ts`(模擬 8 ルール)。DB に版つきで保存し、署名を検証してから実行
- 取込の正規化: `src/normalize.ts`(和暦・全角・△▲・「調整中」・名寄せ・期限超過の確定)
- ワークフロー: `src/service.ts`(実行・レビュー・凍結/再実行・例外承認・提出)、API は `src/app.ts`
- 履歴: ハッシュチェーン(`src/lib/hashChain.ts`)。外部アンカーで末尾の切り詰め・全行の作り直しも検出

## 動かす

```bash
npm ci
npm test                         # 196 件
npx tsx scripts/eval.ts golden   # 評価セットの実行(検出率・誤検知)
npm run build && JWT_SECRET=$(openssl rand -hex 24) SIGNING_KEY=$(openssl rand -hex 24) \
  ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

SIGNING_KEY はルールパッケージの署名鍵(JWT_SECRET とは別の値で、DB と別の場所に保管)。

## 使い方(API の流れ)

1. 管理者: `POST /api/reference-tables/lender_master|procedure_sets`(参照表の版を登録)→ `POST /api/packages`(ルール)
2. 職員: `POST /api/cases`(取込データ)→ `POST /api/cases/:id/runs`(実行)→ `GET /api/runs/:id`(根拠つきの結果)
3. レビュー: 職員が回答 → 有資格の審査担当が承認(回答者本人は承認できない)
4. 提出: `GET /api/runs/:id/gate` → `POST /api/runs/:id/submit`。Hard で阻止されたら、権限者が `POST /api/runs/:id/exceptions`
5. 凍結・再実行: `POST /api/runs/:id/freeze` → `POST /api/runs/:id/rerun`(`packageVersion` を指定すると新しいルール版の影響を比較)
6. 監査: `GET /api/audit/verify`、`GET /api/audit/anchor`(アンカーは DB の外に保管し、`?anchorSeq=&anchorHash=` で照合)

## 未実装・未確認

画面(FR-17/18)、PDF、OIDC/SAML、保存時の暗号化、SBOM・脆弱性検査、原本の不変版取得、CSV 取込、Docker の実ビルド・配備、実データ。詳しくは docs/案件概要.md。
