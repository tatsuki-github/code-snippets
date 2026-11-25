# devcontainer.json の使い方

```text
.devcontainer/devcontainer.json   ← このファイル
docker-compose.dev.yml            ← アプリ（app）と PostgreSQL（scaffold の docker-compose.dev.yml）
```

- VS Code で「Dev Containers: Reopen in Container」、または GitHub Codespaces で開く
- 新しく入った人は Docker と VS Code だけ入れれば、同じ版の Node.js・DB・拡張機能で始められる
- `dockerComposeFile` の `service` は compose の中のアプリのサービス名に合わせる（DB は compose 側で起動）
- 秘密（API キー）はここに書かない。Codespaces なら Codespaces secrets、ローカルなら `.env`（コミットしない）
- `docker-outside-of-docker` はホストの Docker を使う（コンテナの中から `docker build` できる）。不要なら消す
