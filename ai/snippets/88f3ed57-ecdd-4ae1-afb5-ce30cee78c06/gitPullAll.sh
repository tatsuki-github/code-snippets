#!/bin/bash
# Daily git pull --ff-only for every repository under the home folder
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
export GIT_TERMINAL_PROMPT=0
LOG_DIR="$HOME/scripts/logs"; mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/git-pull-$(date +%Y%m%d).log"
echo "=== start $(date '+%Y-%m-%d %H:%M:%S') ===" >> "$LOG"
find "$HOME" -maxdepth 6 \( -path "$HOME/Library" -o -path "$HOME/.*" -o -name node_modules -o -path "*/OneDrive*" -o -path "$HOME/.Trash" \) -prune -o -type d -name .git -print 2>/dev/null | sed 's#/\.git$##' | while read -r r; do
  echo "--- $r" >> "$LOG"
  perl -e 'alarm 120; exec @ARGV' git -C "$r" pull --ff-only >> "$LOG" 2>&1
  echo "exit=$?" >> "$LOG"
done
echo "=== end $(date '+%Y-%m-%d %H:%M:%S') ===" >> "$LOG"
find "$LOG_DIR" -name 'git-pull-*.log' -mtime +30 -delete
