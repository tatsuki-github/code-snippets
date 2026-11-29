# 地図のピンのまとめ表示（ズームごとのクラスタリング・件数つきの丸・Web メルカトルの画面距離）

ID: d71b0c7a-2d41-4797-be2f-3eaa21e00de4
Revision: 1
Fingerprint: 8ac75bb8d680905b2278d16f4cf51b89788433c67499fec5e775e9a8eac522ad

## 用途
地図に出す大量のピンを、ズームレベルごとに画面上で近いものを 1 つの丸（件数・メンバー・平均位置）にまとめる。Web メルカトルの画面座標で、ID 順の起点から radiusPx 以内のピンをまとめるので、格子の境目で近いピンが分かれない。最大ズームではまとめずに返し、入力の順に依らず同じ結果になる。
- 地図のピンのまとめ表示（ズームごとのクラスタリング・件数つきの丸・Web メルカトルの画面距離）が必要な案件の実装で。
- 地図に出す大量のピンを、ズームレベルごとに画面上で近いものを 1 つの丸（件数・メンバー・平均位置）にまとめる。Web メルカトルの画面座標で、ID 順の起点から radiusPx 以内のピンをまとめるので、格子の境目で近いピンが分かれない。最大ズームではまとめずに返し、入力の順に依らず同じ結果になる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- clusterPoints.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル clusterPoints.ts を同じフォルダへ配置し、import パスを調整する。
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
- 画面上の距離で判断するため、地図ライブラリのタイルサイズ（256px 前提）と合わない場合は radiusPx で調整する。数万件を超える場合は、事前にサーバー側で範囲を絞るか、空間インデックス（R-tree）を使う。日付変更線をまたぐ範囲は別々に扱う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（clusterPoints.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/clusterPoints.ts",
    "commit": null,
    "sha256": "9c122874237afea2e5287f1c1e0062d98766e3c19c05c5270bedafd3595016f9",
    "modified": false
  },
  "provenance": [
    {
      "file": "clusterPoints.ts",
      "path": "scripts/catalog/biz-library/clusterPoints.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
