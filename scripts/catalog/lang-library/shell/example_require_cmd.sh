#!/usr/bin/env bash
source "$(dirname "$0")/require_cmd.sh"

require_cmd bash git || exit 1
echo "必要なコマンドがすべてあります"
