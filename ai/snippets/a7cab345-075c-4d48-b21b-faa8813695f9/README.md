# プロンプト配布版の内容ハッシュと同じ版の上書き防止

ID: a7cab345-075c-4d48-b21b-faa8813695f9
Revision: 4
Fingerprint: ba750e036b44d262eaf1a49f65f9d2f744531104dc74e60a11d12a2a7be89791

## 用途
プロンプトとモデル設定を同じ版として固定し、後から違う内容を同じ版名で公開する操作を拒否します。
- プロンプト配布版の内容ハッシュと同じ版の上書き防止が必要な案件の実装で。
- プロンプトとモデル設定を同じ版として固定し、後から違う内容を同じ版名で公開する操作を拒否します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- llmPromptRevisionLock.ts
- canonicalJson.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル llmPromptRevisionLock.ts、canonicalJson.ts を同じフォルダへ配置し、import パスを調整する。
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
- 版とハッシュの一意性は永続層で保証します。プロンプトやツール設定に秘密鍵を含めないようにします。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（llmPromptRevisionLock.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/llmPromptRevisionLock.ts",
    "commit": null,
    "sha256": "47380ae92988057de761077e81e609cf7fb7809f95c05d1cb90228ce7e896ae9",
    "modified": false
  },
  "provenance": [
    {
      "file": "llmPromptRevisionLock.ts",
      "path": "scripts/catalog/biz-library/llmPromptRevisionLock.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "canonicalJson.ts",
      "path": "scripts/catalog/biz-library/canonicalJson.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
