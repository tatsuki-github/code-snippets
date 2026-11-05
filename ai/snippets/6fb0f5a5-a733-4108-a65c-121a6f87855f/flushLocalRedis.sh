#!/usr/bin/env bash
set -euo pipefail

PORT="6379"
IMAGE="redis:7-alpine"

echo "Flushing Redis on localhost:$PORT..."

CONTAINER_ID=""
CONTAINER_ID=$(docker ps --filter "publish=$PORT" --format "{{.ID}}" 2>/dev/null | head -n1 || true)

flush_redis() {
  if [[ -n "$CONTAINER_ID" ]]; then
    docker exec "$CONTAINER_ID" redis-cli FLUSHALL
  else
    echo "No container publishing port $PORT found. Using redis-cli via Docker against the host..."
    docker run --rm "$IMAGE" redis-cli -h host.docker.internal -p "$PORT" FLUSHALL
  fi
}

if ! flush_redis; then
  echo
  echo "Failed to flush Redis. Is Docker running and Redis listening on port $PORT?"
  exit 1
fi

echo
echo "Redis flushed successfully."
