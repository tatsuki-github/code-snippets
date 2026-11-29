# リフレッシュトークンのローテーション（使い捨て・再利用の検知で系列ごと失効・再送の猶予・ハッシュ保存）

ID: 3f845f83-58d9-4cdf-9110-e65f56ec2b2c
Revision: 2
Fingerprint: 3c3b626db70f8b89a1290455d044c09cccd44ed5cdf555bd97a88dbd35a289fb

## 用途
リフレッシュトークンを使うたびに新しいものへ交換し、使用済みのトークンが猶予後に再び使われたら盗用とみなして同じ系列をすべて失効させる。通信の再試行による再送は系列を壊さずに失敗させる。保存するのは SHA-256 のハッシュだけ。
- リフレッシュトークンのローテーション（使い捨て・再利用の検知で系列ごと失効・再送の猶予・ハッシュ保存）が必要な案件の実装で。
- リフレッシュトークンを使うたびに新しいものへ交換し、使用済みのトークンが猶予後に再び使われたら盗用とみなして同じ系列をすべて失効させる。通信の再試行による再送は系列を壊さずに失敗させる。保存するのは SHA-256 のハッシュだけ。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- refreshRotation.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル refreshRotation.ts を同じフォルダへ配置し、import パスを調整する。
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
- Node.js 専用。メモリ版は単一プロセス用で、本番は DB 用の TokenStore を実装する（交換は原子的に）。Cookie は HttpOnly・Secure・SameSite を付ける。アクセストークンの発行・検証は含まない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（refreshRotation.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/refreshRotation.ts",
    "commit": null,
    "sha256": "5077774b905f1b8e9f9400c40a3ff72d1a8500d18690addc8b5b31d8aaa9ae92",
    "modified": false
  },
  "provenance": [
    {
      "file": "refreshRotation.ts",
      "path": "scripts/catalog/biz-library/refreshRotation.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
