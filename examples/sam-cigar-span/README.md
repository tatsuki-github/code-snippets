# sam-cigar-span

SAMのPOSとCIGARから、参照座標とクエリ配列の消費長を求めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Call-Bioinformatics-Biostatistics-Specialists-Remote-Needed-Long-Term_~022107839525506205985/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

標準のMIDNSHP=X演算子を扱います。POS=0またはCIGAR=*は座標不明として返し、SAMファイル全体の適合性は検証しません。 [公式仕様](https://samtools.github.io/hts-specs/SAMv1.pdf)

スニペットは `samCigarSpan` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
