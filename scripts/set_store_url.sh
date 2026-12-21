#!/usr/bin/env bash
# Usage: bash scripts/set_store_url.sh "https://chromewebstore.google.com/detail/<name>/<id>" ["<edge-store-url>"]
# Writes the URL into docs/config.json so the website's Install button switches to the real one-click Chrome Web Store flow.
set -euo pipefail
cd "$(dirname "$0")/.."
URL="${1:-}"; EDGE="${2:-}"
case "$URL" in
  https://chromewebstore.google.com/*|https://chrome.google.com/webstore/*) ;;
  "") echo "Usage: $0 <chrome-web-store-url> [edge-addons-url]"; exit 1;;
  *) echo "That does not look like a Chrome Web Store URL: $URL"; exit 1;;
esac
python3 - "$URL" "$EDGE" <<'PY'
import json, sys
p = "docs/config.json"
c = json.load(open(p))
c["chromeStoreUrl"] = sys.argv[1]
if sys.argv[2]: c["edgeStoreUrl"] = sys.argv[2]
json.dump(c, open(p, "w"), indent=2); open(p, "a").write("\n")
print("docs/config.json ->", c)
PY
echo "Next: push to GitHub (bash publish_github.sh ai-web-agent). The website Install button will then open the Chrome Web Store page."
