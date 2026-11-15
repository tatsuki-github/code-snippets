# 表データの結合・集計・ピボット・重複除去・並べ替え・型の推定（SQL と同じ値の扱い）

ID: 955962f2-aef3-44cd-99ad-bbf6babf8966
Revision: 1
Fingerprint: 2e3b71dc363f8860e05f18ad081c0d9099b11de50992bae450f897cff3039596

## 用途
オブジェクトの配列（CSV・JSON・API の結果）に対して、結合（inner / left / right / full・複数キー・列名の衝突・多対多）、GROUP BY の集計（count・sum・avg・min・max・distinct・first・last）、縦横の変換（pivot / unpivot）、重複除去、安定な並べ替え、列の型の推定（整数・小数・真偽・日付・日時・文字列・空。先頭 0 の郵便番号・桁あふれの ID は文字列）を行う。値の扱いは SQL に合わせる（null のキーは一致しない・null は 1 つのグループ・sum は null を無視）。
- 表データの結合・集計・ピボット・重複除去・並べ替え・型の推定（SQL と同じ値の扱い）が必要な案件の実装で。
- オブジェクトの配列（CSV・JSON・API の結果）に対して、結合（inner / left / right / full・複数キー・列名の衝突・多対多）、GROUP BY の集計（count・sum・avg・min・max・distinct・first・last）、縦横の変換（pivot / unpivot）、重複除去、安定な並べ替え、列の型の推定（整数・小数・真偽・日付・日時・文字列・空。先頭 0 の郵便番号・桁あふれの ID は文字列）を行う。値の扱いは SQL に合わせる（null のキーは一致しない・null は 1 つのグループ・sum は null を無視）。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- tableOps.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル tableOps.ts を同じフォルダへ配置し、import パスを調整する。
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
- すべてメモリ上の処理で、数十万行までの用途向け（巨大なデータは csvStream で絞ってから）。ハッシュ結合なので結合キーは文字列化できる値。空の表との外部結合で列をそろえるには leftColumns / rightColumns を渡す。型の推定はサンプルの値による推定で、実際のスキーマの代わりにはならない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（tableOps.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/tableOps.ts",
    "commit": null,
    "sha256": "28d622014a23fc11f1b748f146767ddda649d5757ff78e783c0413219a3f190b",
    "modified": false
  },
  "provenance": [
    {
      "file": "tableOps.ts",
      "path": "scripts/catalog/pc-library/tableOps.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
