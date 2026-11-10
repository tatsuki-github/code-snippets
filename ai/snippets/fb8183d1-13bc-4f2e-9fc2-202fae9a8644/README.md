# ルールパッケージの管理（lint・署名・互換性判定・適用開始日）

ID: fb8183d1-13bc-4f2e-9fc2-202fae9a8644
Revision: 4
Fingerprint: 65bfe34f7f5fb5e6d0b8e67915c282b645ff7de8d6dfce46294ed7d056edabc8

## 用途
ルール一式を版つきデータとして扱うための検査と管理: 形式検査、静的 lint（未知の演算・未束縛変数・スコープ違反）、ハッシュと HMAC 署名、意味変更と表示変更の判別、版上げ規則、基準日に有効な版の選択。
- ルールパッケージの管理（lint・署名・互換性判定・適用開始日）が必要な案件の実装で。
- ルール一式を版つきデータとして扱うための検査と管理: 形式検査、静的 lint（未知の演算・未束縛変数・スコープ違反）、ハッシュと HMAC 署名、意味変更と表示変更の判別、版上げ規則、基準日に有効な版の選択。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- rulePackage.ts
- canonicalJson.ts
- ruleExpr.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル rulePackage.ts、canonicalJson.ts、ruleExpr.ts を同じフォルダへ配置し、import パスを調整する。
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
- 署名鍵は DB・JWT 鍵とは別の値にして DB の外に保管する。実行のたびにハッシュと署名を検証し、不一致なら実行を中止する。登録済みの版は更新させない（DB トリガーで禁止する）。意味変更は過去の結果の解釈を変えるため、適用開始日を直前の版より後にする。lint は構文的な誤りだけを見る（ルールの意味の正しさは評価セットで確かめる）。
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
    "path": "scripts/catalog/biz-library/rulePackage.ts",
    "commit": null,
    "sha256": "7d85d50a7aa85281c1976b2b2fdc087d40c12879b0038bd5cf80e208fc527fd6",
    "modified": false
  },
  "provenance": [
    {
      "file": "rulePackage.ts",
      "path": "scripts/catalog/biz-library/rulePackage.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "canonicalJson.ts",
      "path": "scripts/catalog/biz-library/canonicalJson.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "ruleExpr.ts",
      "path": "scripts/catalog/biz-library/ruleExpr.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
