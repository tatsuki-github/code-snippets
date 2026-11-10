# DMARC 集計 XML の要約（アラインメント・適用処置）

ID: 627b469b-8ef7-4d71-a374-e354aa3ba283
Revision: 1
Fingerprint: 4f43043d0c39fa5a2273556657e0382928093fd003bc906759c68c4b05ab17c4

## 用途
DMARC 集計レポートの件数を、SPF/DKIM アラインメントと none・pass・quarantine・reject の適用処置に分けて集計する。
- DMARC 集計 XML の要約（アラインメント・適用処置）が必要な案件の実装で。
- DMARC 集計レポートの件数を、SPF/DKIM アラインメントと none・pass・quarantine・reject の適用処置に分けて集計する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- dmarcAggregate.ts
- xmlLite.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル dmarcAggregate.ts、xmlLite.ts を同じフォルダへ配置し、import パスを調整する。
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
- 解凍済みの XML 1 件が対象。RFC 9990 の名前空間と旧来の名前空間なしの形式に対応する。XSD 全体の検証、メール受信、レポート間の重複排除は対象外。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: unverified
未確認

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/dmarcAggregate.ts",
    "commit": null,
    "sha256": "0179c41effd02db48e131104bb62f803b49c833b0212ad16a35102a8ed499d36",
    "modified": false
  },
  "provenance": [
    {
      "file": "dmarcAggregate.ts",
      "path": "scripts/catalog/biz-library/dmarcAggregate.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "xmlLite.ts",
      "path": "scripts/catalog/biz-library/xmlLite.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
