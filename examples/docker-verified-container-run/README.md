# docker-verified-container-run

作成した不変IDで設定を照合し、制約に合うコンテナだけを実行して、成功・失敗に関係なく削除します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

Docker操作はシェルを介さず、管理下の専用デーモンに接続します。作成応答を受け取れなかった場合の回収は実行基盤側で扱います。 [公式仕様](https://docs.docker.com/engine/containers/run/)

スニペットは `dockerVerifiedContainerRun` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。

## Dockerでの実行

Docker DesktopまたはLinuxコンテナを実行できるDocker Engineを使います。検証用イメージはDocker公式のPythonイメージのダイジェストで固定しています。初回だけイメージを取得し、実行には接続先のDockerコンテキストを明示します。

```bash
docker --context desktop-linux pull docker.io/library/python@sha256:a0f57064cbdcd6285fa45f51237ab0b35ea8ebaed06a1f5973e89e19dfb86704
npm run smoke:docker -- desktop-linux
```

検査するのはUID、ルートファイルシステムの読み取り専用フラグ、有効なネットワークインターフェース、IPv4のデフォルト経路、`/tmp` の書き込み、実行後のコンテナ削除です。CPU・メモリ・PIDの上限は起動前のDocker設定で確認します。
