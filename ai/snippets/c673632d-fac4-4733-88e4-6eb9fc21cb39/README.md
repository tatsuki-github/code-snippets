# 予約枠の計算（営業時間・刻み・所要時間・同時対応数・JST）

ID: c673632d-fac4-4733-88e4-6eb9fc21cb39
Revision: 1
Fingerprint: 57400727cae4596af3720778d5f2213080611bc7b4df0b2f538004eb119ccf80

## 用途
営業時間・刻み・メニューの所要時間と後片付け時間・同時対応数・既存予約・受付締切から空き枠を返す純粋関数と、JST（+09:00）の日付/時刻の変換。
- 予約枠の計算（営業時間・刻み・所要時間・同時対応数・JST）が必要な案件の立ち上げで。
- 営業時間・刻み・メニューの所要時間と後片付け時間・同時対応数・既存予約・受付締切から空き枠を返す純粋関数と、JST（+09:00）の日付/時刻の変換。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- bookingSlots.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル bookingSlots.ts を配置する。
3. example.ts を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.ts

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- 日本（夏時間なし）専用。休業日・祝日の判定と、予約の確定時の再確認（トランザクション内で再計算する）は呼び出し側で行う。日をまたぐ営業時間は未対応。
- tests/scaffold-booking.test.ts で、境界（閉店ぎりぎり・後片付け込みの重なり・受付締切・存在しない日付）を確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.ts の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/bookingSlots.ts",
    "commit": null,
    "sha256": "2af242e14021337e57df96a576bd3d83da5dd4be8837d24102f5313e5125a842",
    "modified": false
  },
  "provenance": [
    {
      "file": "bookingSlots.ts",
      "path": "scripts/catalog/scaffold-library/bookingSlots.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
