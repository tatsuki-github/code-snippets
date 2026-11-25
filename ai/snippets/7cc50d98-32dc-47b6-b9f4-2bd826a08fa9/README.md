# HTML の無害化（許可した要素と属性だけ・危険な URL の拒否・閉じ忘れの補正・DOM 不要）

ID: 7cc50d98-32dc-47b6-b9f4-2bd826a08fa9
Revision: 2
Fingerprint: cad3e35f8632f38355176bfc5c8ef1fcc7d5959f094ea75fe9acf160a7cdab39

## 用途
利用者が書いたリッチテキスト・メール本文・CMS の入力を、許可した要素と属性だけに絞る。script / style / iframe / svg は中身ごと消し、on* 属性・style・id を落とし、href / src は実体参照と制御文字を解いてから javascript: / data: などを拒否する。閉じ忘れを閉じ、出力はすべてエスケープし直すので、通し直しても変わらない。
- HTML の無害化（許可した要素と属性だけ・危険な URL の拒否・閉じ忘れの補正・DOM 不要）が必要な案件の実装で。
- 利用者が書いたリッチテキスト・メール本文・CMS の入力を、許可した要素と属性だけに絞る。script / style / iframe / svg は中身ごと消し、on* 属性・style・id を落とし、href / src は実体参照と制御文字を解いてから javascript: / data: などを拒否する。閉じ忘れを閉じ、出力はすべてエスケープし直すので、通し直しても変わらない。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- htmlSanitize.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル htmlSanitize.ts を同じフォルダへ配置し、import パスを調整する。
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
- 完全な HTML パーサーではない。許可する要素・属性は必要な最小限にし、ブラウザで表示する前にも CSP を併用する。class を許すと CSS による表示の偽装ができるので注意。DOM が使えるならブラウザ側では DOMPurify も検討する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（htmlSanitize.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/htmlSanitize.ts",
    "commit": null,
    "sha256": "80d28cd183e31d608eed0f37ba50caf1f552174617991093336839c1545588f7",
    "modified": false
  },
  "provenance": [
    {
      "file": "htmlSanitize.ts",
      "path": "scripts/catalog/biz-library/htmlSanitize.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
