# XML ⇄ JSON の変換（属性は @名前・本文は #text・同名の子は配列・DOCTYPE と ENTITY を拒否）

ID: 19e46c06-3a04-48d7-97e6-3f54f0e17349
Revision: 1
Fingerprint: d484e9de49178b7a22320bdc40da894a485e88413a17733f744bb87180beeba8

## 用途
XML 文字列を JSON にし（xmltodict と同じ流儀: 属性は @名前、属性や子を持つ要素の本文は #text、同名の子が複数なら配列、空の要素は null、名前空間の接頭辞は名前に残す）、JSON を XML にする。変換前に、安全な XML パーサー（DOCTYPE・ENTITY の拒否・サイズ・深さ・ノード数の上限）で読む。単一要素の配列化（alwaysArray）・値の変換フック（先頭 0 の ID を守る）・属性接頭辞と本文キーの変更を選べ、JSON → XML は要素名・属性名を XML の名前として検査し、値をエスケープし、制御文字を除く。
- XML ⇄ JSON の変換（属性は @名前・本文は #text・同名の子は配列・DOCTYPE と ENTITY を拒否）が必要な案件の実装で。
- XML 文字列を JSON にし（xmltodict と同じ流儀: 属性は @名前、属性や子を持つ要素の本文は #text、同名の子が複数なら配列、空の要素は null、名前空間の接頭辞は名前に残す）、JSON を XML にする。変換前に、安全な XML パーサー（DOCTYPE・ENTITY の拒否・サイズ・深さ・ノード数の上限）で読む。単一要素の配列化（alwaysArray）・値の変換フック（先頭 0 の ID を守る）・属性接頭辞と本文キーの変更を選べ、JSON → XML は要素名・属性名を XML の名前として検査し、値をエスケープし、制御文字を除く。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- xmlConvert.ts
- xmlLite.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル xmlConvert.ts、xmlLite.ts を同じフォルダへ配置し、import パスを調整する。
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
- 混在した本文（テキストと子要素が交互）は、本文をつなげて #text に入れるので、元の位置は失われる。コメント・処理命令は無視する。名前空間は接頭辞のまま扱い、URI の解決はしない（xmlLite の ns を使う）。XSD の検証・XPath・XSLT は含まない。大きな XML（数十 MB）はメモリ上に全体を持つ。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（xmlConvert.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/xmlConvert.ts",
    "commit": null,
    "sha256": "c8c711526634bf337b1aae8f62deb96418fc06458bf441896fe5c00729efaa3f",
    "modified": false
  },
  "provenance": [
    {
      "file": "xmlConvert.ts",
      "path": "scripts/catalog/biz-library/xmlConvert.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "xmlLite.ts",
      "path": "scripts/catalog/biz-library/xmlLite.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
