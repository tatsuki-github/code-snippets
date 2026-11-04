# Code Snippets

React と TypeScript のコードをローカルで管理するアプリです。Node.js 20.19 以降または 22.12 以降が必要です。

```bash
npm install
npm run dev
```

http://127.0.0.1:10080 を開いてください。データは `data/snippets/` に保存されます。画面のエクスポートから JSON のバックアップを取得できます。フロントエンドと API はローカルホストのみで待ち受けます。

`npm run build` で型検査とフロントエンドのビルドを実行します。保存したコードはアプリ上で実行されません。
