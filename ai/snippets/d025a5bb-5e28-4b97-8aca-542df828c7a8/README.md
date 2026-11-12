# 議事録の自動生成（要約・決定事項・ToDo）

ID: d025a5bb-5e28-4b97-8aca-542df828c7a8
Revision: 2
Fingerprint: ba78d91246db62deb4ac604d25f0233e99b26c602720479136d4fa03313504b0

## 用途
文字起こしを発言単位で分割し、部分ごとに抽出して統合。ToDo の重複除去と期限形式の検証、文字起こし内の指示への耐性。
- 議事録の自動生成（要約・決定事項・ToDo）が必要な案件の実装で。
- 文字起こしを発言単位で分割し、部分ごとに抽出して統合。ToDo の重複除去と期限形式の検証、文字起こし内の指示への耐性。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- meetingNotes.ts
- structuredOutput.ts
- promptTemplate.ts
- claudeClient.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル meetingNotes.ts、structuredOutput.ts、promptTemplate.ts、claudeClient.ts を同じフォルダへ配置し、import パスを調整する。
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
- 音声の文字起こし自体は含まない（別サービスで作る）。担当者・期限の誤りがありうるため、参加者の確認後に共有する。相対期限は today を基準に解釈させる。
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
    "path": "scripts/catalog/biz-library/meetingNotes.ts",
    "commit": null,
    "sha256": "c47607420189fb5bb4560c86a8f79248e334483d2964d4d244f6cea5167cb7cc",
    "modified": false
  },
  "provenance": [
    {
      "file": "meetingNotes.ts",
      "path": "scripts/catalog/biz-library/meetingNotes.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "structuredOutput.ts",
      "path": "scripts/catalog/biz-library/structuredOutput.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "promptTemplate.ts",
      "path": "scripts/catalog/biz-library/promptTemplate.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "claudeClient.ts",
      "path": "scripts/catalog/biz-library/claudeClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
