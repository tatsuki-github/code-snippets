# coco-yolo-bbox-export

COCOのxywh注釈を画像境界で切り取り、YOLO形式の正規化座標へ変換します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Data-and-Lidar-Annotation-Specialist_~022119696217856077572/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

検出ボックスに限定します。カテゴリ順を明示し、iscrowd付き注釈と画面外のボックスは出力から除きます。 [公式仕様](https://github.com/cocodataset/cocoapi/blob/master/PythonAPI/pycocotools/coco.py)

スニペットは `cocoYoloBoxes` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
