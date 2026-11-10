# chess-rank

チェス大会管理サイトの開発依頼から、入力済み対局からの順位集計を切り出したダミー案件です。 [募集要項](https://www.freelancer.com/projects/web-development/chess-tournament-web-app-development)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/games.json
```

サンプルでは選手AとDが勝点1.5・タイブレーク0.5で同率1位になり、次の選手は3位になります。

勝ち1、引き分け0.5、負け0。勝点が同じときは、対戦相手の最終勝点と対戦で得た点の積を足したSonneborn–Bergerで比較します。実対局のみを扱い、不戦勝やペアリングは別工程です。 [仕様](https://handbook.fide.com/chapter/TieBreakRegulations032026)

変換・検証は `chessStandings` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
