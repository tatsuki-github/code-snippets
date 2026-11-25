# renovate.json の使い方

1. GitHub に Renovate の GitHub App を入れ、対象のリポジトリを選ぶ
2. リポジトリの直下に `renovate.json` を置く（最初の PR「Configure Renovate」をマージしてもよい）

```bash
npx --yes --package renovate -- renovate-config-validator renovate.json   # 設定の検証
```

Dependabot（dependabot.yml）との違い:

- 更新をまとめる・自動マージ・リリース直後の版を待つ（minimumReleaseAge）・Actions をハッシュで固定、が設定だけでできる
- 両方を有効にすると同じ更新の PR が 2 つ立つので、どちらかに寄せる（セキュリティアラートだけ Dependabot に残すのは可）

注意:

- 自動マージは CI（テスト・型検査）が必須チェックになっているブランチでだけ有効にする
- `minimumReleaseAge: 3 days` は、公開直後に取り下げられた版・乗っ取られた版を取り込まないため。セキュリティ修正は待たない設定にしてある
