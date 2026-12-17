#!/usr/bin/env bash
# AI Web Agent - one-command installer (macOS / Linux)
#   curl -fsSL https://musman550.github.io/ai-web-agent/downloads/install-mac-linux.sh | bash
# Downloads the extension to ~/AI-Web-Agent, copies that path to your clipboard and opens chrome://extensions.
# Chrome does not allow scripts or websites to install extensions silently, so ONE click is left for you:
# turn on "Developer mode" -> "Load unpacked" -> paste the path. Re-run this script to update, then click Reload on the extension.
set -euo pipefail
URL="${ZIP_URL:-https://musman550.github.io/ai-web-agent/downloads/ai-web-agent-extension.zip}"
DEST="${AWA_DEST:-$HOME/AI-Web-Agent}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
echo "==> Downloading $URL"
curl -fsSL "$URL" -o "$TMP/ext.zip"
echo "==> Extracting to $DEST"
if command -v unzip >/dev/null 2>&1; then unzip -q -o "$TMP/ext.zip" -d "$TMP/x"
else python3 -c "import zipfile,sys;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])" "$TMP/ext.zip" "$TMP/x"; fi
mkdir -p "$DEST"
cp -R "$TMP/x/ai-web-agent/." "$DEST/"
[ -f "$DEST/manifest.json" ] || { echo "Install failed: manifest.json missing"; exit 1; }
VER="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['version'])" "$DEST/manifest.json" 2>/dev/null || echo '?')"
echo "==> Installed AI Web Agent v$VER in $DEST"
copied=no
for c in "pbcopy" "wl-copy" "xclip -selection clipboard" "xsel --clipboard --input"; do
  if command -v ${c%% *} >/dev/null 2>&1; then printf '%s' "$DEST" | $c && copied=yes && break; fi
done
[ "$copied" = yes ] && echo "==> Folder path copied to clipboard"
if [ "${AWA_NO_OPEN:-0}" != "1" ]; then
  if [ "$(uname)" = "Darwin" ]; then open -a "Google Chrome" "chrome://extensions" 2>/dev/null || open "chrome://extensions" 2>/dev/null || true
  else for b in google-chrome google-chrome-stable chromium chromium-browser brave-browser microsoft-edge; do
    if command -v $b >/dev/null 2>&1; then nohup $b "chrome://extensions" >/dev/null 2>&1 & break; fi; done; fi
fi
cat <<MSG

Last step (10 seconds, Chrome requires it):
  1. On chrome://extensions turn ON  "Developer mode"  (top right)
  2. Click  "Load unpacked"  and select:  $DEST
  3. Pin the extension, open Claude / ChatGPT / Gemini, click the icon -> "Auto Messenger"
Updating later: run this script again, then press the reload arrow on the extension card.
MSG
