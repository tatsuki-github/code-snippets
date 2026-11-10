# fasta-reference-qc

参照ゲノムのFASTAを逐次読み、配列ごとの塩基数とGC比を検査します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Call-Bioinformatics-Biostatistics-Specialists-Remote-Needed-Long-Term_~022107839525506205985/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

アラインメント前のDNA FASTAを対象にし、GC比の分母は確定塩基A・C・G・Tとします。 [公式仕様](https://www.ncbi.nlm.nih.gov/genbank/fastaformat/)

スニペットは `fastaReferenceStats` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
