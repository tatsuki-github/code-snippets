# オンライン状態（プレゼンス）とハートビートの死活監視（online / away / offline・状態変化のイベント・明示的な切断）

ID: e775ac52-5004-4e0a-9e3c-ba46cf4aa5d0
Revision: 1
Fingerprint: 4797d0676ced235d8e459a230e077fb28bf6701db33270c1dd4ff42459b2ca6b

## 用途
最後の通信時刻と最後の操作時刻から online・away・offline を判定し、状態が変わったときのイベント（誰が何から何へ）を返す。ハートビートの受信、明示的な切断、定期的な掃除（sweep）、状態での一覧、古い記録の破棄を含む。チャット、IoT デバイス、ワーカーの稼働監視に。
- オンライン状態（プレゼンス）とハートビートの死活監視（online / away / offline・状態変化のイベント・明示的な切断）が必要な案件の実装で。
- 最後の通信時刻と最後の操作時刻から online・away・offline を判定し、状態が変わったときのイベント（誰が何から何へ）を返す。ハートビートの受信、明示的な切断、定期的な掃除（sweep）、状態での一覧、古い記録の破棄を含む。チャット、IoT デバイス、ワーカーの稼働監視に。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- presenceTracker.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル presenceTracker.ts を同じフォルダへ配置し、import パスを調整する。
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
- メモリ版は単一プロセス用（複数台では Redis などへ）。時計はサーバー側の時刻で揃える（端末の時刻を信用しない）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（presenceTracker.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/presenceTracker.ts",
    "commit": null,
    "sha256": "a2f7ff7f91d97115d3cbf25e27551e1cb264b3c95d1617b4acb60a3946ff663d",
    "modified": false
  },
  "provenance": [
    {
      "file": "presenceTracker.ts",
      "path": "scripts/catalog/biz-library/presenceTracker.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
