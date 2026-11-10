# http-media-range

MP3配信の公開募集から、Content-LengthとRangeに対応する部分を切り出しました。 [募集要項](https://www.freelancer.com/projects/web-development/fix-content-length-header)

Node.js 22以上で実行できます。ループバック上のHTTPサーバーを起動し、多バイト文字を含む8バイトの固定データで配信結果を確認した後、サーバーを閉じます。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルではHEAD、指定区間、末尾範囲、範囲外、古いETagでの再開を試します。区間はバイト単位で計算し、取得した本文を16進数で表示します。If-Rangeの強いETagが一致すれば206、変更されていれば200で全体を返します。取得できない範囲には416と現在のサイズを返します。

大きなファイルに組み込むときは、同じ版のファイルから長さとETagを取得し、計算結果の区間だけをストリームで読みます。複数範囲の要求は全体を返します。 [RFC 9110の公式仕様](https://www.rfc-editor.org/rfc/rfc9110.html#section-14)

利用するスニペットは `httpByteRange` と `nodeServer` です。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
