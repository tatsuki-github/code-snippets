# 日付・数値・相対時刻の書式を揃えるヘルパー（next-intl 4 の useFormatter / getFormatter：不正な日付の表示・一定日数を超えたら日付に切り替える相対時刻・通貨・比率・ファイルの大きさ）

ID: c6ab6f72-acb3-41e5-b62b-9fd8f397b417
Revision: 2
Fingerprint: 0d1b1cb58d8a4d85ad25e3dd3d887a03b380f14649974aa8b67189ad670fcd61

## 用途
useFormatter / getFormatter の Formatter から、アプリで使う書式（date・longDate・time・dateTime・number・integer・percent・currency・compact・bytes・relative・range・list）をまとめた関数を作る。Date・ミリ秒・ISO 文字列を受け、null や不正な日付は '—' にし、相対時刻は maxRelativeDays を超えたら日付で出す。getRequestConfig に渡せる formats も同じ定義から出す。
- 多言語化（next-intl）を新しい案件に組み込むときの土台として。
- useFormatter / getFormatter の Formatter から、アプリで使う書式（date・longDate・time・dateTime・number・integer・percent・currency・compact・bytes・relative・range・list）をまとめた関数を作る。Date・ミリ秒・ISO 文字列を受け、null や不正な日付は '—' にし、相対時刻は maxRelativeDays を超えたら日付で出す。getRequestConfig に渡せる formats も同じ定義から出す。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- next-intl: ^4.16.2 (runtime) useFormatter・getFormatter と書式の型。
- Node.js 20 以上（ESM・TypeScript strict）。npm install next-intl。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- intlFormat.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. intlFormat.ts を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（intlFormat.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.tsx

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- 言語とタイムゾーンは next-intl の設定（getRequestConfig の timeZone）に従う。相対時刻の基準を描画のたびに new Date() にするとハイドレーションの警告になるので、useNow({ updateInterval }) か getNow() の値を渡す。通貨は呼び出し側で通貨コードを決める（既定 JPY）。表示の細部（全角の ￥ や空白）は Node / ブラウザの ICU のデータで変わりうる。
- 同梱テスト（intlFormat.test.ts）で next-intl の createFormatter（ja / en・Asia/Tokyo）に通し、入力の変換と不正値、日付・時刻・曜日つき・期間（前後の入れ替え）、相対時刻と日付への切り替え、小数・整数・比率・通貨（JPY / USD）・短縮・ファイルの大きさ・bigint、並べ方（and / or）の出力文字列を確認（Node 22 の ICU のデータでの結果）。Server Component / Client Component での描画は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（intlFormat.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/i18n/intlFormat.ts",
    "commit": null,
    "sha256": "b1e7e9f21802756bda1932bc3de5e49ad989a3f05621d47fc84bc8eb750360b4",
    "modified": false
  },
  "provenance": [
    {
      "file": "intlFormat.ts",
      "path": "scripts/catalog/stack-library/i18n/intlFormat.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
