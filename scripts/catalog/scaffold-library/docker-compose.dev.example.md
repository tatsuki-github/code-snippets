# docker-compose.dev.yml の使い方

1. プロジェクト直下へ配置する（`Dockerfile` が必要）。
2. パスワードは環境変数で渡す: `POSTGRES_PASSWORD=dev docker compose -f docker-compose.dev.yml up --build`
3. DB・Redis はローカルのみ（127.0.0.1）に公開している。本番の構成には流用しない。
4. データを消すとき: `docker compose -f docker-compose.dev.yml down -v`
