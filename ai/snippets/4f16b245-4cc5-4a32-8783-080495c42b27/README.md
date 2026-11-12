# io-hotspots

ID: 4f16b245-4cc5-4a32-8783-080495c42b27
Revision: 1
Fingerprint: 36628ea477a1d08f35eb2637c55f92ee01002082181a2fa73c67791dd6ecc6fa

## 用途
I/O パフォーマンスの確認メモ（開発者向け）
- io-hotspots.ts の処理を他プロジェクトで再利用するとき。
- I/O パフォーマンスの確認メモ（開発者向け）

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- io-hotspots.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル io-hotspots.ts を配置し、import/パスを調整する。
3. Example.ts を参考に呼び出す。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/owntra/src/lib/perf/io-hotspots.ts",
    "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
    "sha256": "276832c128fa63333628f57d7f928668ce5cdb4b4429958faf17d2e2bd967df1",
    "modified": false,
    "scannedFrom": "Desktop/private/owntra/src/lib/perf/io-hotspots.ts"
  },
  "provenance": [
    {
      "file": "io-hotspots.ts",
      "path": "Desktop/private/owntra/src/lib/perf/io-hotspots.ts",
      "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
