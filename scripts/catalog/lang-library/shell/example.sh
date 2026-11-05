#!/usr/bin/env bash
# retry.sh と同じディレクトリに置いて実行する。
source "$(dirname "$0")/retry.sh"

count_file=$(mktemp)
echo 0 > "$count_file"
flaky() {
  local n; n=$(<"$count_file"); n=$((n + 1)); echo "$n" > "$count_file"
  (( n >= 3 ))
}

retry 5 0.01 flaky && echo "succeeded after $(<"$count_file") calls"
