#!/usr/bin/env bash
# Builds the Chrome Web Store edition: store/ai-web-agent-store.zip (manifest.json at the zip root).
# Differences from the GitHub edition: no "debugger" permission, and eval / cdp / upload actions are disabled
# (the Web Store restricts the debugger permission and remotely supplied code). Everything else is identical.
set -euo pipefail
cd "$(dirname "$0")/.."
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
FILES=(manifest.json background.js agent_page.js agent.html agent.js agent.css exporter.js popup.html popup.css popup.js content.js shared.js site_probe.js icons/icon16.png icons/icon32.png icons/icon48.png icons/icon128.png LICENSE)
for f in "${FILES[@]}"; do mkdir -p "$TMP/$(dirname "$f")"; cp "$f" "$TMP/$f"; done
python3 - "$TMP" <<'PY'
import sys, json, re
d = sys.argv[1]
m = json.load(open(d + "/manifest.json"))
m["permissions"] = [p for p in m["permissions"] if p != "debugger"]
m["name"] = "AI Web Agent + Auto Messenger"
json.dump(m, open(d + "/manifest.json", "w"), indent=2)
b = open(d + "/background.js").read()
assert "const STORE = false;" in b
open(d + "/background.js", "w").write(b.replace("const STORE = false;", "const STORE = true;", 1))
print("store manifest permissions:", m["permissions"])
PY
mkdir -p store
OUT="store/ai-web-agent-store.zip"; rm -f "$OUT"
python3 - "$TMP" "$OUT" <<'PY'
import sys, os, zipfile
src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for root, _, files in os.walk(src):
        for f in sorted(files):
            p = os.path.join(root, f); z.write(p, os.path.relpath(p, src))
print("built", out, os.path.getsize(out), "bytes")
PY
