# ランディングページ（LP）の生成（1 ファイルの静的 HTML・JavaScript なし・OGP・FAQ 構造化データ）

ID: 0bac0505-fc65-44a7-9e2a-e4a3b0567167
Revision: 2
Fingerprint: 1cd88aaa51e9a011eaa102fea5e30907c2504d6a18ad02a87d6f8355de6710c6

## 用途
内容のデータから、ヒーロー・特長・導入の流れ・料金・お客様の声・よくある質問・問い合わせフォーム・フッターを持つ LP を作る。スマートフォン対応、見出しの階層、キーボード操作、OGP、FAQ の構造化データを含み、文章のエスケープとリンク先の検査を行う。
- ランディングページ（LP）の生成（1 ファイルの静的 HTML・JavaScript なし・OGP・FAQ 構造化データ）が必要な案件の実装で。
- 内容のデータから、ヒーロー・特長・導入の流れ・料金・お客様の声・よくある質問・問い合わせフォーム・フッターを持つ LP を作る。スマートフォン対応、見出しの階層、キーボード操作、OGP、FAQ の構造化データを含み、文章のエスケープとリンク先の検査を行う。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- landingPage.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル landingPage.ts を同じフォルダへ配置し、import パスを調整する。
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
- 画像（ロゴ・写真）は扱わず、文字と絵文字だけで構成する。問い合わせフォームは送信するだけなので、受信側で入力検証・自動投稿よけ（website の値が入っていたら捨てる）・CSRF 対策・通知を実装する。アクセス解析・同意バナー・A/B テスト・特定商取引法などの表記の内容は利用先で用意する。強調色は白い文字とのコントラスト 4.5 以上を要求する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（landingPage.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/landingPage.ts",
    "commit": null,
    "sha256": "845a85b367d84452f9aedea22117d54f1a6ed8f76fcf88998a434c749aa9304c",
    "modified": false
  },
  "provenance": [
    {
      "file": "landingPage.ts",
      "path": "scripts/catalog/biz-library/landingPage.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
