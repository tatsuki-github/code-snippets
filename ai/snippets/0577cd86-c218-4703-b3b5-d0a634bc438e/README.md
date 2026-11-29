# SRT 字幕の WebVTT 変換とタイミング補正

ID: 0577cd86-c218-4703-b3b5-d0a634bc438e
Revision: 2
Fingerprint: 29d605cbaa07e788ac1633d3cccabeafb5131ede106ba551f072ec9239a01e30

## 用途
番号付きの SRT 字幕を HTML の track 要素で使える WebVTT に変換する。ミリ秒単位で遅延・前倒しし、開始時刻順に整列する。重なりと複数行の本文を保持し、除外・切り詰めの件数を返す。
- SRT 字幕の WebVTT 変換とタイミング補正が必要な案件の実装で。
- 番号付きの SRT 字幕を HTML の track 要素で使える WebVTT に変換する。ミリ秒単位で遅延・前倒しし、開始時刻順に整列する。重なりと複数行の本文を保持し、除外・切り詰めの件数を返す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- srtToWebVtt.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル srtToWebVtt.ts を同じフォルダへ配置し、import パスを調整する。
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
- 空行で区切られた、重複しない字幕番号と時刻行を持つプレーンテキスト SRT が対象。本文の装飾タグは文字として保持する。ファイルの文字コード変換、既存の WebVTT の編集、動画からの字幕抽出は呼び出し側で行う。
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
    "path": "scripts/catalog/biz-library/srtToWebVtt.ts",
    "commit": null,
    "sha256": "dde00f4b881c5b40373bf9c51e84b59c3d872151d771c52a8b3f23fdfd3546c1",
    "modified": false
  },
  "provenance": [
    {
      "file": "srtToWebVtt.ts",
      "path": "scripts/catalog/biz-library/srtToWebVtt.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
