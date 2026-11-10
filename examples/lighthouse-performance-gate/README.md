# lighthouse-performance-gate

Webサイトの表示速度改善を求める公開募集から、CIで性能予算を判定する部分を切り出したダミー案件です。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Core-Web-Vitals-Optimization-Specialist_~022095895099442908636/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

同じ設定で取得したLighthouseのラボ計測を入力にします。サンプルでは3回の中央値を求め、LCPだけが設定上限を超えます。終了コードは基準内で `0`、超過で `1`、入力エラーで `2` です。 [公式仕様](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)

処理は `lighthouseBudget` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
