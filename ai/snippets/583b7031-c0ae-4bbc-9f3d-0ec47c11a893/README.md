# 動画の固定領域マスキング用 FFmpeg フィルター

ID: 583b7031-c0ae-4bbc-9f3d-0ec47c11a893
Revision: 2
Fingerprint: ab3317227d68b07fbe5cf9a441318fcf51fa9af5d0ac9db217c34c846c77403c

## 用途
ピクセル矩形とミリ秒区間から FFmpeg の drawbox フィルターを生成する。開始を含み終了を含まない区間で不透明な黒塗りを行う。
- 動画の固定領域マスキング用 FFmpeg フィルターが必要な案件の実装で。
- ピクセル矩形とミリ秒区間から FFmpeg の drawbox フィルターを生成する。開始を含み終了を含まない区間で不透明な黒塗りを行う。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- redactionFilter.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル redactionFilter.ts を同じフォルダへ配置し、import パスを調整する。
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
- 固定矩形だけに対応。回転・拡縮を反映したフィルター入力フレームの寸法と座標を使い、先頭フレーム基準で区間を指定する。追跡、音声編集、匿名化の成否の判定は対象外。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（redactionFilter.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/redactionFilter.ts",
    "commit": null,
    "sha256": "fe682e6ceeb0e271eff599ca3186dad0f48b6a495c6ac0250bd4888c8a091745",
    "modified": false
  },
  "provenance": [
    {
      "file": "redactionFilter.ts",
      "path": "scripts/catalog/biz-library/redactionFilter.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
