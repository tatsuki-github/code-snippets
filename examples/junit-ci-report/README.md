# junit-ci-report

複数のJUnit XMLを読み、実際のtestcaseから成功・失敗・エラー・スキップを集計します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Test-Planning-and-Reporting_~022091936410602096314/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

testsuitesと入れ子のtestsuiteのカウンターを足し合わせず、個々のケースを1回ずつ数えます。

pytestなどのtestsuiteとtestsuites形式を対象にします。再実行の結果をまとめる場合は、利用先で集計対象のファイルを選びます。 [公式仕様](https://docs.pytest.org/en/stable/how-to/output.html#creating-junitxml-format-files)

スニペットは `junitSummary` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
