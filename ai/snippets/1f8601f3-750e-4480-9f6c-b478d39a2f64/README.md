# 区間の演算（和・積・差・隙間・重なりの数・IPv4 の範囲）

ID: 1f8601f3-750e-4480-9f6c-b478d39a2f64
Revision: 1
Fingerprint: d0fed41af51f14f3da3f4991c4045046c11bb648256599fdb3f296c1c8a12714

## 用途
数値の半開区間の集まりについて、まとめ・和・積・差・範囲内の隙間・合計の長さ・重なりの本数の変化点と最大を求める。整数の閉区間（番号の範囲）と IPv4 の CIDR・範囲表記にも対応。
- 区間の演算（和・積・差・隙間・重なりの数・IPv4 の範囲）が必要な案件の実装で。
- 数値の半開区間の集まりについて、まとめ・和・積・差・範囲内の隙間・合計の長さ・重なりの本数の変化点と最大を求める。整数の閉区間（番号の範囲）と IPv4 の CIDR・範囲表記にも対応。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- intervalOps.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル intervalOps.ts を同じフォルダへ配置し、import パスを調整する。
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
- 区間は数値（ミリ秒・分・番号）で表す。日付や時刻の変換は呼び出し側で行う。IPv6 は扱わない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（intervalOps.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/intervalOps.ts",
    "commit": null,
    "sha256": "1b8639b21eeb40b3e590bafa6a77e1a7393f2b6009882e08df7ea87eb57670b5",
    "modified": false
  },
  "provenance": [
    {
      "file": "intervalOps.ts",
      "path": "scripts/catalog/pc-library/intervalOps.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
