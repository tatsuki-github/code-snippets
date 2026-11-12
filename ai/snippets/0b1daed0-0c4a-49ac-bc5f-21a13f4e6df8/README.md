# 安全な XML の読み取りと書き出し（DOCTYPE・ENTITY 拒否・サイズと深さの上限・名前空間・ローカル名でたどる）

ID: 0b1daed0-0c4a-49ac-bc5f-21a13f4e6df8
Revision: 5
Fingerprint: ab0c421d132deb4457c9d670b6d96d3cca41c5f1e726c96c7ecf0b6c331c9b2c

## 用途
外部から受け取る XML を、依存なしの小さなパーサーで要素の木にする。DOCTYPE・ENTITY（XXE・entity 展開爆弾の入口）は拒否し、定義済みの 5 つと数値参照だけ展開。サイズ・深さ・ノード数の上限があり、スタックで読むので深い入れ子でも再帰しない。名前空間は接頭辞と解決した URI を持ち、A/B/C のローカル名のパスでたどれる。書き出し用に escapeXml（XML で使えない制御文字の除去）と tag を備える。
- 安全な XML の読み取りと書き出し（DOCTYPE・ENTITY 拒否・サイズと深さの上限・名前空間・ローカル名でたどる）が必要な案件の実装で。
- 外部から受け取る XML を、依存なしの小さなパーサーで要素の木にする。DOCTYPE・ENTITY（XXE・entity 展開爆弾の入口）は拒否し、定義済みの 5 つと数値参照だけ展開。サイズ・深さ・ノード数の上限があり、スタックで読むので深い入れ子でも再帰しない。名前空間は接頭辞と解決した URI を持ち、A/B/C のローカル名のパスでたどれる。書き出し用に escapeXml（XML で使えない制御文字の除去）と tag を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- xmlLite.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル xmlLite.ts を同じフォルダへ配置し、import パスを調整する。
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
- XSD の検証・XPath・名前空間の厳密な扱い・ストリーミングは対象外。属性の値は正規化せずそのまま（空白の畳み込みなし）。要素が数十万を超える巨大な XML には SAX 型のストリーミングパーサーを使う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/xmlLite.ts",
    "commit": null,
    "sha256": "24f8cd30a0f37c0c975b7969d8af817e6719679600c40f53daab26549e547e19",
    "modified": false
  },
  "provenance": [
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
