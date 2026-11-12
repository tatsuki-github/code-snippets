# git-pull-platform-apps

ID: 982b03cc-49f1-4ca4-a8b1-cfda9bb6ec38
Revision: 1
Fingerprint: e734e1048aade2d6cf02cdd9d7406dda49190fb782cfe64c31adf0640d7cbb9b

## 用途
git-pull-platform-apps.ps1 の再利用可能な処理。
- git-pull-platform-apps.ps1 の処理を他プロジェクトで再利用するとき。
- git-pull-platform-apps.ps1 の再利用可能な処理。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: node; SSR: compatible

- Node.js / シェル環境で使用する。

## 配置する実装
- git-pull-platform-apps.ps1

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル git-pull-platform-apps.ps1 を配置し、import/パスを調整する。
3. example.ps1 を参考に呼び出す。

## 使用例
- example.ps1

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
    "path": "scripts/lib/git-pull-platform-apps.ps1",
    "commit": null,
    "sha256": "ddd0b676933430ad68bcf0708f98a8dc4e14b6311408a57cccbf707c4475f506",
    "modified": false,
    "scannedFrom": "aiplatform/scripts/lib/git-pull-platform-apps.ps1"
  },
  "provenance": [
    {
      "file": "git-pull-platform-apps.ps1",
      "path": "scripts/lib/git-pull-platform-apps.ps1",
      "commit": null,
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
