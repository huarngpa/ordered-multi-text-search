#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
ARCHIVE_NAME="${1:-ordered-multi-text-search-amo.zip}"
ARCHIVE_PATH="$DIST_DIR/$ARCHIVE_NAME"

mkdir -p "$DIST_DIR"
rm -f "$ARCHIVE_PATH"

cd "$ROOT_DIR"

zip -r "$ARCHIVE_PATH" \
  manifest.json \
  background.js \
  content-script.js \
  content.css \
  LICENSE \
  README.md \
  icons \
  popup \
  shared

echo "Created $ARCHIVE_PATH"
