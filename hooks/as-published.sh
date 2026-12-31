#!/usr/bin/env bash
# .claude/hooks/protect-secrets.sh — refuse to read or edit env files and keys
input=$(cat)
path=$(jq -r '.tool_input.file_path // empty' <<<"$input")

case "$path" in
  *.env|*.env.*|*.pem|*.key)
    [[ "$path" == *.env.example ]] && exit 0
    echo "Blocked: $path may contain secrets. Use .env.example instead." >&2
    exit 2
    ;;
esac
exit 0
