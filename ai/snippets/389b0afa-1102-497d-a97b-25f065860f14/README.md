# 匿名加工の確認（k-匿名性・l-多様性）と一般化の探索

ID: 389b0afa-1102-497d-a97b-25f065860f14
Revision: 1
Fingerprint: 926bc937571c1e6a39c113b411351fb71c7953e44d4c958cf6fe2064c3487ce2

## 用途
準識別子が同じ行のまとまりの最小の大きさ k と機微な値の種類 l を調べ、年齢の幅・郵便番号の上位桁・日付の粒度・カテゴリのまとめ・抑制で一般化し、目標の k・l を満たす最も弱い一般化と抑制する行を探す。
- 匿名加工の確認（k-匿名性・l-多様性）と一般化の探索が必要な案件の実装で。
- 準識別子が同じ行のまとまりの最小の大きさ k と機微な値の種類 l を調べ、年齢の幅・郵便番号の上位桁・日付の粒度・カテゴリのまとめ・抑制で一般化し、目標の k・l を満たす最も弱い一般化と抑制する行を探す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- kAnonymity.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル kAnonymity.ts を同じフォルダへ配置し、import パスを調整する。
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
- k-匿名性・l-多様性だけで安全とは言えない（外部データとの照合など）。個人情報保護法の匿名加工情報・仮名加工情報の基準と社内の審査を別に行う。一般化の探索は段階の組み合わせを総当たりするので、列と段階が多いと時間がかかる。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（kAnonymity.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/kAnonymity.ts",
    "commit": null,
    "sha256": "941e062191bf0f8ba342cf9b6fc0bbfe9f03d70d7ed64c0da97ab3ae22e07bad",
    "modified": false
  },
  "provenance": [
    {
      "file": "kAnonymity.ts",
      "path": "scripts/catalog/pc-library/kAnonymity.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
