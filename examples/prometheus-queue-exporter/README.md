# prometheus-queue-exporter

監視用の数値をPrometheusテキスト形式へ変換し、ラベルの改行や引用符をエスケープします。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Senior-Site-Reliability-Engineer_~022118679259600360890/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

キュー名の改行や引用符を1ラベルとして保持し、ラベル集合が同じ系列の二重出力を拒否します。

text/plain; version=0.0.4のcounterとgaugeに限定します。ヒストグラム、時系列の永続化、ラベル数の運用上限は利用先で扱います。 [公式仕様](https://prometheus.io/docs/instrumenting/exposition_formats/)

スニペットは `prometheusText` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
