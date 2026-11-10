# openssh-ed25519-inventory

インベントリに取り込むOpenSSH公開鍵を検査し、SHA256指紋に正規化します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

ssh-ed25519の単一公開鍵行を対象にします。コメントは識別に使わず、許可鍵の配布や鍵所有の確認は別に行います。 [公式仕様](https://www.rfc-editor.org/rfc/rfc8709.html#section-4)

スニペットは `sshEd25519Fingerprint` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
