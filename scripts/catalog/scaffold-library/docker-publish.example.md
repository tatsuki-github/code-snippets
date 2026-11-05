# docker-publish.yml の使い方

1. `.github/workflows/docker-publish.yml` として配置する。
2. `file:` を実際の Dockerfile 名（例: Dockerfile.node を `Dockerfile` にコピーしたもの）に合わせる。
3. `git tag v1.0.0 && git push --tags` で GHCR（ghcr.io/<owner>/<repo>）へ公開される。
4. パッケージの公開範囲（private/public）は GitHub のパッケージ設定で確認する。
