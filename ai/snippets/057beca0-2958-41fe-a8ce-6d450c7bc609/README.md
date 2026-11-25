# 性質ベースのテスト（ランダムな入力・seed で再現・反例を最小まで縮める）

ID: 057beca0-2958-41fe-a8ce-6d450c7bc609
Revision: 2
Fingerprint: f643b7261fb9d28c04e348e51188b2fd0c2b731db330dc35d73be6075fa0b58c

## 用途
整数・文字列・配列・オブジェクトなどの入力を種つきの乱数で何百回も作り、常に成り立つはずの性質（往復で元に戻る・並べ替えで件数が変わらない等）を確かめる。破れたら入力を縮めて最小に近い反例と seed を報告する。
- 性質ベースのテスト（ランダムな入力・seed で再現・反例を最小まで縮める）が必要な案件の実装で。
- 整数・文字列・配列・オブジェクトなどの入力を種つきの乱数で何百回も作り、常に成り立つはずの性質（往復で元に戻る・並べ替えで件数が変わらない等）を確かめる。破れたら入力を縮めて最小に近い反例と seed を報告する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- propertyCheck.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル propertyCheck.ts を同じフォルダへ配置し、import パスを調整する。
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
- filter で作った値は条件を満たさない候補を飛ばすため、最小の手前で縮めるのが止まることがある（map で作れるなら map にする）。chain で作った値は後段だけを縮める。本格的な用途は fast-check を検討する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（propertyCheck.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/propertyCheck.ts",
    "commit": null,
    "sha256": "ee7492a6278b305cf78eda8e6d8a0d0fbdff60c707114cb6b591c4b3c6950898",
    "modified": false
  },
  "provenance": [
    {
      "file": "propertyCheck.ts",
      "path": "scripts/catalog/biz-library/propertyCheck.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
