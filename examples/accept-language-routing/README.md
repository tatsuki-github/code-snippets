# accept-language-routing

対応する言語からAccept-Languageに合う候補を選び、q=0の除外を適用します。 [公開募集](https://www.freelancer.com/projects/translation/complete-website-translation-integration)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

明示的に除外された日本語はワイルドカードがあっても選ばず、同じ言語範囲では優先順を保ちます。

RFC 4647のBasic Filteringに限定します。未対応ならnullを返すため、既定言語で返すか406にするかを利用先で決めます。キャッシュにはVary: Accept-Languageを設定します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.4)

スニペットは `acceptLanguage` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
