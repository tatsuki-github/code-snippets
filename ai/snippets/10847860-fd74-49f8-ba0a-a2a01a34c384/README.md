# ストリーミング中の Markdown の安定表示（閉じていない強調・コード・リンク・表の保留）

ID: 10847860-fd74-49f8-ba0a-a2a01a34c384
Revision: 1
Fingerprint: ebd802dc57cc3c6d7eff72134e488070d9b84b22114954d669aa01cebbd81842

## 用途
生成途中の Markdown で、閉じていない **・*・~~・インラインコード・コードフェンスを閉じ、書きかけのリンク・画像は文字だけにし、区切り行の届いていない表や記号だけの行を保留して、表示のちらつきを防ぐ。
- ストリーミング中の Markdown の安定表示（閉じていない強調・コード・リンク・表の保留）が必要な案件の実装で。
- 生成途中の Markdown で、閉じていない **・*・~~・インラインコード・コードフェンスを閉じ、書きかけのリンク・画像は文字だけにし、区切り行の届いていない表や記号だけの行を保留して、表示のちらつきを防ぐ。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- streamingMarkdown.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル streamingMarkdown.ts を同じフォルダへ配置し、import パスを調整する。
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
- 表示用の整形で、HTML のサニタイズは描画側で行う。入れ子の複雑な構文（引用の中のコードなど）は完全には扱わない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（streamingMarkdown.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/streamingMarkdown.ts",
    "commit": null,
    "sha256": "d7ab98321dbe15a137aff578e99db1a8b43c5892467df94b3e61440fb4df0f2a",
    "modified": false
  },
  "provenance": [
    {
      "file": "streamingMarkdown.ts",
      "path": "scripts/catalog/biz-library/streamingMarkdown.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
