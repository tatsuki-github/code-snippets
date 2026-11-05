#!/usr/bin/env bash
set -euo pipefail

# Ensure Redis is running on localhost:6379 via Docker.
# - If Docker CLI missing: install Docker Desktop (Homebrew)
# - If Docker daemon not running: start Docker Desktop and wait
# - If Redis image missing: docker pull
# - If container exists but stopped: docker start
# - If container missing: docker run

CONTAINER="narekomu-redis"
IMAGE="redis:7-alpine"
PORT="6379"

check_port() {
  nc -z 127.0.0.1 "$PORT" >/dev/null 2>&1
}

ensure_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    if command -v brew >/dev/null 2>&1; then
      echo "Docker not found. Installing Docker Desktop via Homebrew..."
      brew install --cask docker
    else
      echo "[ERROR] Docker not found and Homebrew is unavailable."
      echo "        Install Docker Desktop manually:"
      echo "        https://docs.docker.com/desktop/setup/install/mac-install/"
      exit 1
    fi
  fi

  if docker info >/dev/null 2>&1; then
    return 0
  fi

  if [[ "$(uname)" == "Darwin" ]]; then
    echo "Starting Docker Desktop..."
    open -a Docker
  else
    echo "[ERROR] Docker is installed but the daemon is not running."
    echo "        Start Docker Desktop manually, then run this script again."
    exit 1
  fi

  echo "Waiting for Docker daemon (up to 3 minutes)..."
  for _ in $(seq 1 90); do
    if docker info >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done

  echo "[ERROR] Docker daemon did not become ready in time."
  echo "        Open Docker Desktop, wait until it is running, then try again."
  exit 1
}

ensure_redis_image() {
  if docker image inspect "$IMAGE" >/dev/null 2>&1; then
    return 0
  fi

  echo "Pulling Redis image: $IMAGE"
  docker pull "$IMAGE"
}

ensure_docker

if check_port; then
  echo "Redis is already available at redis://localhost:$PORT"
  exit 0
fi

echo "Redis is not reachable on port $PORT."

ensure_redis_image

if docker container inspect "$CONTAINER" >/dev/null 2>&1; then
  echo "Starting existing container: $CONTAINER"
  if ! docker start "$CONTAINER" >/dev/null; then
    echo "[ERROR] Failed to start container $CONTAINER."
    echo "        Check logs: docker logs $CONTAINER"
    exit 1
  fi
else
  echo "Creating container: $CONTAINER"
  if ! docker run --detach --name "$CONTAINER" --publish "$PORT:$PORT" "$IMAGE"; then
    echo "[ERROR] Failed to create Redis container."
    exit 1
  fi
fi

echo "Waiting for Redis on port $PORT (up to 30 seconds)..."
for _ in $(seq 1 15); do
  if check_port; then
    echo "Redis is ready at redis://localhost:$PORT"
    exit 0
  fi
  sleep 2
done

echo "[ERROR] Timed out waiting for Redis on port $PORT."
echo "        Check logs: docker logs $CONTAINER"
exit 1