# kintone の revision つき差分同期と更新競合検知

ID: b802b165-1598-459f-bccb-5478ad945bde
Revision: 1
Fingerprint: a143eefd3c7c21bc2529762e217ee39e1f5dd6a244b06868741830306d79c7dd

## 用途
取得済み revision で変更のある文字列フィールドだけを更新し、他の更新との競合を別結果として返す。
- kintone の revision つき差分同期と更新競合検知が必要な案件の実装で。
- 取得済み revision で変更のある文字列フィールドだけを更新し、他の更新との競合を別結果として返す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- kintoneRevisionSync.ts
- kintoneApi.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル kintoneRevisionSync.ts、kintoneApi.ts を同じフォルダへ配置し、import パスを調整する。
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
- 文字列値のフィールドに限定する。対象アプリとフィールドは利用先で許可リスト化し、競合時は再読込して業務側で判断する。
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
    "path": "scripts/catalog/biz-library/kintoneRevisionSync.ts",
    "commit": null,
    "sha256": "a6a335465fdff7a2a9f832da55dbe334cdb3aae1687a72ac2c31b90fd813f45c",
    "modified": false
  },
  "provenance": [
    {
      "file": "kintoneRevisionSync.ts",
      "path": "scripts/catalog/biz-library/kintoneRevisionSync.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "kintoneApi.ts",
      "path": "scripts/catalog/biz-library/kintoneApi.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
