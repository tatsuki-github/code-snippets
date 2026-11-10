# hls-live-window-resume

ライブプレイリストの更新で、再取得済みの区間、新規区間、取り逃したシーケンス数を区別します。 [関連分野の公開募集](https://www.freelancer.com/projects/bash-scripting/ffmpeg-hls-stream-processing-script)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

単一の通常HLSメディアプレイリストを対象にします。同一オリジンを使い、バイト範囲と低遅延差分プレイリストは扱いません。 [公式仕様](https://www.rfc-editor.org/rfc/rfc8216.html#section-4.3.3.2)

スニペットは `hlsLiveWindow` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
