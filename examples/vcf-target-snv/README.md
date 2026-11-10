# vcf-target-snv

VCFの1始まりの座標とFILTERを確認し、対象領域の一塩基変異を抽出します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Call-Bioinformatics-Biostatistics-Specialists-Remote-Needed-Long-Term_~022107839525506205985/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

VCF 4.xのPASS済み単塩基置換が対象です。アレルの臨床的な意味や遺伝子型は判定しません。 [公式仕様](https://samtools.github.io/hts-specs/VCFv4.5.pdf)

スニペットは `vcfTargetSnv` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
