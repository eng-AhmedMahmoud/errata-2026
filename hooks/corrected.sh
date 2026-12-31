#!/usr/bin/env bash
# Same hook, but anything unexpected blocks the call instead of allowing it.
trap 'echo "protect-secrets hook failed, blocking" >&2; exit 2' ERR
input=$(cat)
path=$(jq -r '.tool_input.file_path // empty' <<<"$input")

case "$path" in
  *.env.example) exit 0 ;;
  *.env|*.env.*|*.pem|*.key)
    echo "Blocked: $path may contain secrets. Use .env.example instead." >&2
    exit 2
    ;;
esac
exit 0
