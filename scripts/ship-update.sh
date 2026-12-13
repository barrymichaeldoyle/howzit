#!/bin/sh
# Publishes the JavaScript as an over-the-air update, then sends its source
# maps to Sentry so a crash in the update has readable frames.
#
#   pnpm ship:update "What changed"
set -eu

if [ $# -lt 1 ] || [ -z "$1" ]; then
  echo "Say what changed: pnpm ship:update \"What changed\"" >&2
  exit 1
fi

EAS_NO_VCS=1 npx --yes eas-cli@latest update \
  --channel production --environment production --platform ios \
  --non-interactive --message "$1" </dev/null

# A token in the environment wins. Otherwise use the Sentry CLI's login.
if [ -z "${SENTRY_AUTH_TOKEN:-}" ] && command -v sentry >/dev/null 2>&1; then
  SENTRY_AUTH_TOKEN="$(sentry auth token 2>/dev/null || true)"
fi
if [ -z "${SENTRY_AUTH_TOKEN:-}" ]; then
  echo "Published, but no Sentry token: source maps were not uploaded." >&2
  echo "Set SENTRY_AUTH_TOKEN or run 'sentry auth login', then run:" >&2
  echo "  npx sentry-expo-upload-sourcemaps dist" >&2
  exit 1
fi
export SENTRY_AUTH_TOKEN
npx sentry-expo-upload-sourcemaps dist
