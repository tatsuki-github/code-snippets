# GPX 1.1 の経路取り込みと GeoJSON プレビュー

ID: 5994fc0b-1aa9-4c9b-b720-a71e869f45bc
Revision: 4
Fingerprint: e0c0aff655ab48e24ee5fdbbc57228174ea14d565d6ef6f3cf7c73284deeb60e

## 用途
GPS のルートとトラックを区間別の GeoJSON に変換し、距離と累積上昇を求める。トラックが途切れた区間の間には線を引かず、標高が欠けた区間の累積上昇は null にする。
- GPX 1.1 の経路取り込みと GeoJSON プレビューが必要な案件の実装で。
- GPS のルートとトラックを区間別の GeoJSON に変換し、距離と累積上昇を求める。トラックが途切れた区間の間には線を引かず、標高が欠けた区間の累積上昇は null にする。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- gpxPreview.ts
- xmlLite.ts
- geo.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル gpxPreview.ts、xmlLite.ts、geo.ts を同じフォルダへ配置し、import パスを調整する。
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
- GPX 1.1 の rte と trk が対象。ウェイポイント・時刻・拡張属性・完全な XSD 検証は対象外。日付変更線を横断する区間は拒否する。距離は球面上の近似で、累積上昇には GPS の標高ノイズが含まれる。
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
    "path": "scripts/catalog/biz-library/gpxPreview.ts",
    "commit": null,
    "sha256": "0de800b961ae4f277f5846dfa0c91c35693213e1a1c2dae29112596d67722aab",
    "modified": false
  },
  "provenance": [
    {
      "file": "gpxPreview.ts",
      "path": "scripts/catalog/biz-library/gpxPreview.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "xmlLite.ts",
      "path": "scripts/catalog/biz-library/xmlLite.ts",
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
