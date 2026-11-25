# スナップショット用の正規化（UUID・日時・JWT・ポートを名前へ・キーの並べ替え・循環参照）

ID: e4f412d4-3db7-4842-83cc-2f17b423f2d5
Revision: 2
Fingerprint: dedbf1d491c43ae262defdac26bb7d1fa278bff9f9bbe29ec3c3d62cd6d062e5

## 用途
毎回変わる UUID / ULID / ISO 日時 / ミリ秒時刻 / JWT / 長い 16 進トークン / localhost のポートを <UUID-1> のような名前へ置き換え、同じ値には同じ名前をつける。キーを並べ替え、Map / Set / Date / bigint / 循環参照も文字にして、安定したスナップショットにする。
- スナップショット用の正規化（UUID・日時・JWT・ポートを名前へ・キーの並べ替え・循環参照）が必要な案件の実装で。
- 毎回変わる UUID / ULID / ISO 日時 / ミリ秒時刻 / JWT / 長い 16 進トークン / localhost のポートを <UUID-1> のような名前へ置き換え、同じ値には同じ名前をつける。キーを並べ替え、Map / Set / Date / bigint / 循環参照も文字にして、安定したスナップショットにする。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- snapshotNormalize.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル snapshotNormalize.ts を同じフォルダへ配置し、import パスを調整する。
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
- 日付だけ（2026-04-01）や短い ID は置き換えない（maskKeys で指定する）。置き換えの規則は正規表現なので、業務上意味のある 32 桁以上の 16 進文字列も HEX に置き換わる（rules で調整する）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（snapshotNormalize.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/snapshotNormalize.ts",
    "commit": null,
    "sha256": "8cf7efaa9cca962a2d5c58884632d85e484552dad0b6449ba05945d0bf49677c",
    "modified": false
  },
  "provenance": [
    {
      "file": "snapshotNormalize.ts",
      "path": "scripts/catalog/biz-library/snapshotNormalize.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
