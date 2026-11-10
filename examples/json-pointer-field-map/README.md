# json-pointer-field-map

RFC 6901のJSON Pointerで、連携データから設定済みのフィールドを安全に取り出します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Workflow-Automation-API-Integration-Specialist_~022103871435501022584/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

`~0`と`~1`を展開してキーを検索し、配列の先頭ゼロ付きインデックスや継承プロパティは取得しません。

JSON文字列形式のPointerを対象にします。URIフラグメント形式は利用先で変換します。存在しない値とnullを区別します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc6901.html)

スニペットは `jsonPointer` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
