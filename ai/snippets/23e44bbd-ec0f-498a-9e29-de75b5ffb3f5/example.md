# Dockerfile.python の使い方

1. `Dockerfile` としてプロジェクト直下へ配置し、`.dockerignore`（`.venv` `__pycache__` `.git` `.env*`）を作る。
2. `requirements.txt`（バージョン固定）と、`app/main.py` の `app`（FastAPI インスタンス）、`/healthz` を用意する。
3. 動作確認: `docker build -t app . && docker run --rm -p 8000:8000 app`
4. 実際に `docker build` / 起動 / ヘルスチェック（healthy）/ 非 root での動作を確認済み（python:3.12-slim + FastAPI + uvicorn）。
