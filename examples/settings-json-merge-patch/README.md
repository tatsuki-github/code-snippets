# settings-json-merge-patch

RFC 7396に従い、設定の部分更新でオブジェクトをマージし、nullによる削除と配列の置換を扱います。 [公開募集](https://www.freelancer.com/projects/api-developmet/rest-endpoint-enhancement-tweaks)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

通知設定だけを更新し、未指定の項目を保持します。配列は丸ごと置換し、`__proto__`は通常のJSONプロパティとして扱います。

JSONパース後の値を対象にします。変更後のスキーマ・権限・同時更新を検証してから保存してください。入出力は不変データとして扱います。 [公式仕様](https://www.rfc-editor.org/rfc/rfc7396.html)

スニペットは `jsonMergePatch` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
