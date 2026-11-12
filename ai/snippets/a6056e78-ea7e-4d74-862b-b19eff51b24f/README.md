# Google Sheets values.append のRAW書き込みとA1範囲

ID: a6056e78-ea7e-4d74-862b-b19eff51b24f
Revision: 1
Fingerprint: a860dd6642434024f9cdcbe6333c866fbf26d169575ab31130201efb65c81f6c

## 用途
フォームの値を数式にせずGoogle Sheetsに追記するリクエストを作ります。
- Google Sheets values.append のRAW書き込みとA1範囲が必要な案件の実装で。
- フォームの値を数式にせずGoogle Sheetsに追記するリクエストを作ります。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- sheetsRawAppend.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル sheetsRawAppend.ts を同じフォルダへ配置し、import パスを調整する。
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
- スプレッドシートIDとシート名はサーバー設定で指定します。OAuthと、通信エラー時に追記が済んだかの確認は利用先で行います。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/sheetsRawAppend.ts",
    "commit": null,
    "sha256": "bf5c3bc02b7fb5f0447706eb7bae8f7587dac62b002cea3cedb77455ed18f122",
    "modified": false
  },
  "provenance": [
    {
      "file": "sheetsRawAppend.ts",
      "path": "scripts/catalog/biz-library/sheetsRawAppend.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
