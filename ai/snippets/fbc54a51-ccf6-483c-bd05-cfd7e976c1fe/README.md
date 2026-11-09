# 正規化 JSON とハッシュ（凍結・再実行の一致確認・署名の土台）

ID: fbc54a51-ccf6-483c-bd05-cfd7e976c1fe
Revision: 3
Fingerprint: de0f745eb99b2358ca123b76f67bba421614640f7e59869b9d2c0e00078bc7bf

## 用途
キー順・空白に依存しない正規化 JSON（RFC 8785 の部分集合）と SHA-256 ハッシュ、構造の等価判定、JSON Pointer 形式の差分。undefined / NaN / Date / 循環参照 / 壊れた文字列は例外にする。
- 正規化 JSON とハッシュ（凍結・再実行の一致確認・署名の土台）が必要な案件の実装で。
- キー順・空白に依存しない正規化 JSON（RFC 8785 の部分集合）と SHA-256 ハッシュ、構造の等価判定、JSON Pointer 形式の差分。undefined / NaN / Date / 循環参照 / 壊れた文字列は例外にする。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- canonicalJson.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル canonicalJson.ts を同じフォルダへ配置し、import パスを調整する。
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
- 数値は JS の number で、金額は円の整数で持つこと（小数の丸め差を入れない）。配列の順序は意味を持つので並べ替えない（集合を表す配列は呼び出し側で先にソートする）。Date や Map は渡さず、ISO 文字列や配列にして渡す。diffJson の配列比較は添字ごと（挿入があると以降がすべて差分になる）。ハッシュ値は「sha256:」付きで保存し、将来のアルゴリズム変更に備える。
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
    "path": "scripts/catalog/biz-library/canonicalJson.ts",
    "commit": null,
    "sha256": "df7809a21d708906e881d652fe397a00fcd39fb6cdc0c7717003821afb4570b5",
    "modified": false
  },
  "provenance": [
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
