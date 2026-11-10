# dicom-uid-import

DICOM UIの数値成分と終端パディングを検査し、UUIDを2.25形式へ変換します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Healthcare-Integration-Developer-HL7-FHIR-EHR-Legacy-Systems_~022118621749943954565/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

UID文字列の構造だけを扱います。UIDの登録、DICOMファイルの解析、匿名化処理は別工程です。 [公式仕様](https://dicom.nema.org/medical/dicom/2023b/output/chtml/part05/sect_B.2.html)

スニペットは `dicomUid` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
