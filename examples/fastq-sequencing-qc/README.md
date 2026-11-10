# fastq-sequencing-qc

シーケンサーのFASTQを読み、リードの整合性とQ30以上の塩基割合を集計します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Call-Bioinformatics-Biostatistics-Specialists-Remote-Needed-Long-Term_~022107839525506205985/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

Illumina型の4行FASTQとPhred+33を対象にします。圧縮解除とペアエンドIDの照合は利用先で行います。 [公式仕様](https://support-docs.illumina.com/SW/DRAGEN_DPE_Dx_HTML/Content/SW/DRAGENDx/OutputsFASTQ.htm)

スニペットは `fastqReadQc` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
