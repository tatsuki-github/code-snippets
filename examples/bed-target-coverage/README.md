# bed-target-coverage

BED3の0始まり半開区間を重ね、指定領域に含まれる塩基数を二重計上せずに求めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Call-Bioinformatics-Biostatistics-Specialists-Remote-Needed-Long-Term_~022107839525506205985/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

既に同じ参照ゲノムへ整列したBED3が対象です。染色体名の別表記やゲノム版の変換は利用先で行います。 [公式仕様](https://samtools.github.io/hts-specs/BEDv1.pdf)

スニペットは `bedIntervalCoverage` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
