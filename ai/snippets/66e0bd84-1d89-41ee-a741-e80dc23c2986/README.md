# multipart合計サイズの早期拒否

ID: 66e0bd84-1d89-41ee-a741-e80dc23c2986
Revision: 2
Fingerprint: ee95056a084303d3870f01c928a6659cae45c8591b6a5f650b5933bc5246d1e2

## 用途
Content-Length が分かる multipart リクエストを、multer 読込前に合計上限で 413 拒否する。
- アップロード上限・413を実装するとき。
- Content-Length が分かる multipart リクエストを、multer 読込前に合計上限で 413 拒否する。

## 適さない場面
- ブラウザへ直接配布する用途

## 環境と依存
Runtime: node; SSR: compatible
- express: 対応バージョン未確認 (runtime) RequestHandler 型とレスポンス書き込みに使用。
- Node.js環境で使用する。

## 配置する実装
- multipartContentLengthGuard.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル multipartContentLengthGuard.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: ヘッダ省略時は通過。境界・ヘッダ分に 15%+512KB の余裕を見る。上限バイトは呼び出し側で渡す。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/backend/src/utils/multipartContentLengthGuard.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "06e1647a122194a690aa2e6d4c00d8d3737fab6899f8a35478b4a3ee623ed415",
    "modified": true,
    "extractedFile": "multipartContentLengthGuard.ts"
  },
  "provenance": [
    {
      "file": "multipartContentLengthGuard.ts",
      "path": "narekomu-ai-chatbot/backend/src/utils/multipartContentLengthGuard.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "アプリ固有の VECTOR_UPLOAD_LIMITS 依存を外し、maxTotalBytes を必須引数にした。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
