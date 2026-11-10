# モデル提案のツール引数検証と内部エラーの非公開化

ID: e5367bb0-2fa6-4c74-b804-90d988e96103
Revision: 2
Fingerprint: a1f24e6bdb77e32da2bb953974ce8bf901b7dd03ee0bd820db321d4fb5f0407a

## 用途
モデルから届くツール引数をスキーマで検査してから実行し、内部エラーの詳細をモデルへ返さないようにします。
- モデル提案のツール引数検証と内部エラーの非公開化が必要な案件の実装で。
- モデルから届くツール引数をスキーマで検査してから実行し、内部エラーの詳細をモデルへ返さないようにします。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- agentValidatedTools.ts
- toolLoop.ts
- claudeClient.ts
- structuredOutput.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル agentValidatedTools.ts、toolLoop.ts、claudeClient.ts、structuredOutput.ts を同じフォルダへ配置し、import パスを調整する。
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
- 入力検査に加え、利用先で権限と副作用の冪等性を管理します。対応するJSON Schemaは既存バリデーターの範囲です。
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
    "path": "scripts/catalog/biz-library/agentValidatedTools.ts",
    "commit": null,
    "sha256": "43dfd2f2385e5ab45ec0988659ea17a3541f42368ae24aa017b72dee5f5e6397",
    "modified": false
  },
  "provenance": [
    {
      "file": "agentValidatedTools.ts",
      "path": "scripts/catalog/biz-library/agentValidatedTools.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "toolLoop.ts",
      "path": "scripts/catalog/biz-library/toolLoop.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "claudeClient.ts",
      "path": "scripts/catalog/biz-library/claudeClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "structuredOutput.ts",
      "path": "scripts/catalog/biz-library/structuredOutput.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
