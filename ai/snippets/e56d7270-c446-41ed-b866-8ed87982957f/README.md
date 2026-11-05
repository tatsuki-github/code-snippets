# ログ表示用の値リダクション

ID: e56d7270-c446-41ed-b866-8ed87982957f
Revision: 2
Fingerprint: 3147245cd7a8173b14bc885d7e82edf44df23294578f65d377343875d9283904

## 用途
ログ表示用に巨大 base64 を省略し、長い文字列を切り詰める。
- ログ省略・Base64カットを実装するとき。
- ログ表示用に巨大 base64 を省略し、長い文字列を切り詰める。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- redactForLogDisplay.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル redactForLogDisplay.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。
- 元コードのexportと利用側の型・呼び出しを整合させる。

## 制約
- 前提・注意: 表示・デバッグ向け。機密フィールド名のマスクは maskSensitiveData などと併用する。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-studio/frontend/src/utils/redactForLogDisplay.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "d67e629ba25878812778eb2906b9a655ef95c1aa2539d952a0cf56bf3437a047",
    "modified": false
  },
  "provenance": [
    {
      "file": "redactForLogDisplay.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/redactForLogDisplay.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
