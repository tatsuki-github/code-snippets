# 外部URLのSSRF検査

ID: 08f1d095-60ec-4d49-b165-4698305c2bd4
Revision: 4
Fingerprint: 6a2bc1af7d4b2018fe34365ca560f4bcf623442eb70ab521cf4494b6fb6c43a1

## 用途
ユーザー指定の外部URLをホスト文字列とDNS解決後IPで検査し、プライベート帯へのアクセスを拒否する。
- SSRF・アウトバウンドURLを実装するとき。
- ユーザー指定の外部URLをホスト文字列とDNS解決後IPで検査し、プライベート帯へのアクセスを拒否する。

## 適さない場面
- Azure OpenAI など設定固定ホストへの呼び出し
- ブラウザへ直接配布する用途

## 環境と依存
Runtime: node; SSR: compatible
- dns: 対応バージョン未確認 (builtin) dns/promises の lookup に使用。
- net: 対応バージョン未確認 (builtin) IPv4/IPv6 判定に使用。
- Node.js環境で使用する。

## 配置する実装
- outboundUrlSafety.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル outboundUrlSafety.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。

## 維持すべき動作
- fetch の前に assessOutboundUrl または assessOutboundUrlResolved を通す。
- リダイレクト先も再検査する。

## 制約
- 前提・注意: http/https のみ。難読化 IPv4・IPv4-mapped IPv6・userinfo 付きURLを拒否。設定固定ホストへの呼び出しには使わない。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/backend/src/utils/outboundUrlSafety.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "e861fcd66878ba47fed2e0405fd869f7762be0eb0ba1f9f3be763df27423e5ef",
    "modified": false
  },
  "provenance": [
    {
      "file": "outboundUrlSafety.ts",
      "path": "narekomu-ai-chatbot/backend/src/utils/outboundUrlSafety.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
