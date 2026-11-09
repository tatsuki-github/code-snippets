# GeoJSON の検証と空間計算（範囲・包含・長さ・面積）

ID: 0f328b45-17f9-4ecf-801c-1e5b6b2284f0
Revision: 2
Fingerprint: 47497aada278b2c662ca785c298ec0513f07e631ab7f14a083bba9f9f3410084

## 用途
GeoJSON(RFC 7946)の座標・リング・頂点数の検証、bbox と半径の矩形、点が図形(穴あき・凹型)に含まれるか、点から図形までの距離、線の長さ、面積、重心、座標の丸め。
- GeoJSON の検証と空間計算（範囲・包含・長さ・面積）が必要な案件の実装で。
- GeoJSON(RFC 7946)の座標・リング・頂点数の検証、bbox と半径の矩形、点が図形(穴あき・凹型)に含まれるか、点から図形までの距離、線の長さ、面積、重心、座標の丸め。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- geoJson.ts
- geo.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル geoJson.ts、geo.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- 座標は [経度, 緯度] の順。日付変更線をまたぐ図形と、数十 km を超える広域の面積・極付近は不向き(面積は重心まわりの正距円筒図法による近似)。DB の空間索引(PostGIS 等)が使えるなら重い判定は DB に任せ、ここは入力検証と小規模な判定に使う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/geoJson.ts",
    "commit": null,
    "sha256": "c30c9458f794724fb2467776d65100843a93505682ee443a2752b8817676e94c",
    "modified": false
  },
  "provenance": [
    {
      "file": "geoJson.ts",
      "path": "scripts/catalog/biz-library/geoJson.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "geo.ts",
      "path": "scripts/catalog/biz-library/geo.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
