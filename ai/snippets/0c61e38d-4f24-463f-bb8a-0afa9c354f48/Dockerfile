# Node.jsベースイメージから完全なNode.js環境を構築
FROM python:3.13-slim-bullseye

# 作業ディレクトリ設定
WORKDIR /app

# システム依存関係のインストール（nodesource の setup スクリプトは bash 前提）
RUN apt-get update && apt-get install -y \
    bash \
    curl \
    ca-certificates \
    gnupg \
    && rm -rf /var/lib/apt/lists/*

# Node.js 20（公式 NodeSource）。1 RUN にまとめてレイヤーキャッシュの不整合を避ける
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y nodejs \
    && node --version && npm --version && npx --version \
    && rm -rf /var/lib/apt/lists/*

# Python依存関係のインストール
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# uvxをインストール
RUN pip install uv

# アプリケーションコードのコピー
COPY . .

# 環境変数設定
ENV PATH="/root/.local/bin:$PATH"
ENV PYTHONPATH=/app

# ポート公開
EXPOSE 8000

# アプリケーション起動
CMD ["python", "-m", "uvicorn", "mcp-agent:app", "--host", "0.0.0.0", "--port", "8000"] 