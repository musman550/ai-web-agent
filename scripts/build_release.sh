#!/usr/bin/env bash
# Builds docs/downloads/ai-web-agent-extension.zip (extension files only) and docs/version.json.
# Run from anywhere:  bash scripts/build_release.sh
set -euo pipefail
cd "$(dirname "$0")/.."
VER="$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])")"
OUT="docs/downloads/ai-web-agent-extension.zip"
FILES=(manifest.json background.js agent_page.js agent.html agent.js agent.css exporter.js popup.html popup.css popup.js content.js shared.js site_probe.js icons/icon16.png icons/icon32.png icons/icon48.png icons/icon128.png LICENSE README.md)
mkdir -p docs/downloads
python3 - "$OUT" "${FILES[@]}" <<'PY'
import sys, zipfile, os
out, files = sys.argv[1], sys.argv[2:]
if os.path.exists(out): os.remove(out)
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(f, "ai-web-agent/" + f)
print("built", out, os.path.getsize(out), "bytes,", len(files), "files")
PY
# unpacked copy for the website's "Express install" (File System Access API writes these files into a folder the user picks)
rm -rf docs/downloads/ext && mkdir -p docs/downloads/ext
for f in "${FILES[@]}"; do mkdir -p "docs/downloads/ext/$(dirname "$f")"; cp "$f" "docs/downloads/ext/$f"; done
python3 - "$VER" "${FILES[@]}" <<'PY'
import json, sys
json.dump({"version": sys.argv[1], "files": sys.argv[2:]}, open("docs/downloads/ext/files.json", "w"), indent=1)
print("ext/files.json:", len(sys.argv) - 2, "files")
PY
printf '{\n  "version": "%s",\n  "zip": "downloads/ai-web-agent-extension.zip",\n  "released": "%s"\n}\n' "$VER" "$(date -u +%F)" > docs/version.json
echo "version.json -> $VER"
