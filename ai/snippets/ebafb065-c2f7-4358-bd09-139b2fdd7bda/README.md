# Claude のプロンプトキャッシュの設計（cache_control の位置・費用の見積もり・キャッシュを壊す内容の検出）

ID: ebafb065-c2f7-4358-bd09-139b2fdd7bda
Revision: 1
Fingerprint: 663b459d7fbff78610dd9840b30fa68eb44b1bafdb02e2590f08c0fddf879922

## 用途
ツール・システム・資料・会話の区間から、最大 4 個の cache_control を置く位置をモデルごとの最小トークン数を考慮して決め、TTL（5 分・1 時間）ごとのキャッシュあり / なしの入力費用と損益分岐の回数を計算し、日時・UUID などキャッシュを壊す値を見つける。
- Claude のプロンプトキャッシュの設計（cache_control の位置・費用の見積もり・キャッシュを壊す内容の検出）が必要な案件の実装で。
- ツール・システム・資料・会話の区間から、最大 4 個の cache_control を置く位置をモデルごとの最小トークン数を考慮して決め、TTL（5 分・1 時間）ごとのキャッシュあり / なしの入力費用と損益分岐の回数を計算し、日時・UUID などキャッシュを壊す値を見つける。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- promptCachePlan.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル promptCachePlan.ts を同じフォルダへ配置し、import パスを調整する。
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
- 料金・最小トークン数・読み取りの倍率は 2026-11 時点の Anthropic のドキュメントの値で、変わることがある。実際の効果は usage.cache_read_input_tokens で確かめる。API の呼び出しは @anthropic-ai/sdk で行う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（promptCachePlan.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/promptCachePlan.ts",
    "commit": null,
    "sha256": "c73545fd1bd8262cab0c81294f70bcb678223ae744414b7ffba0d9fdee56092b",
    "modified": false
  },
  "provenance": [
    {
      "file": "promptCachePlan.ts",
      "path": "scripts/catalog/biz-library/promptCachePlan.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
