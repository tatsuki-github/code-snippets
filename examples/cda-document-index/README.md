# cda-document-index

CDA文書の識別子、文書コード、文書日時を索引用に取り出します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Healthcare-Integration-Developer-HL7-FHIR-EHR-Legacy-Systems_~022118621749943954565/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

CDA R2の直下ヘッダーを対象にします。患者情報と本文は出力せず、文書識別子のアクセス制御は保管側で行います。 [公式仕様](https://www.hl7.org/cda/stds/core/StructureDefinition-ClinicalDocument.html)

スニペットは `cdaDocumentIndex` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
