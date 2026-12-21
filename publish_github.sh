#!/usr/bin/env bash
# Publishes this folder as a PUBLIC GitHub repo.
# Usage:   ./publish_github.sh [repo-name]
# Token:   export GITHUB_TOKEN=ghp_...   (or you will be asked; input is hidden)
#          Use a fine-grained token with "Administration: write" + "Contents: write",
#          or a classic token with the "public_repo" scope. Revoke it afterwards.
# Windows: run in Git Bash or WSL.
set -euo pipefail
set +x

REPO="${1:-ai-web-agent}"
DESC="Autonomous AI browser agent for Chrome (MV3) + standalone Python/Playwright agent. Inspect pages, plan, click/type, read page code, export replayable scripts. Includes bulk Q&A for AI chats."
TOPICS='["ai-agent","browser-automation","chrome-extension","playwright","llm","web-automation","manifest-v3","claude","python","automation"]'
API="https://api.github.com"

command -v git >/dev/null  || { echo "git not found"; exit 1; }
command -v curl >/dev/null || { echo "curl not found"; exit 1; }
cd "$(dirname "$0")"

TOKEN="${GITHUB_TOKEN:-}"
if [ -z "$TOKEN" ] && [ "${DRY_RUN:-0}" != "1" ]; then
  read -rsp "GitHub token (hidden): " TOKEN; echo
fi
[ -n "$TOKEN" ] || [ "${DRY_RUN:-0}" = "1" ] || { echo "No token given"; exit 1; }

gh_api() { # method path [json]; token never appears in the process list
  local m="$1" p="$2" d="${3:-}"
  if [ -n "$d" ]; then
    curl -sS -X "$m" --config <(printf 'header = "Authorization: Bearer %s"\n' "$TOKEN") \
      -H "Accept: application/vnd.github+json" -H "X-GitHub-Api-Version: 2022-11-28" -d "$d" -w '\n%{http_code}' "$API$p"
  else
    curl -sS -X "$m" --config <(printf 'header = "Authorization: Bearer %s"\n' "$TOKEN") \
      -H "Accept: application/vnd.github+json" -H "X-GitHub-Api-Version: 2022-11-28" -w '\n%{http_code}' "$API$p"
  fi
}

if [ "${DRY_RUN:-0}" = "1" ]; then
  OWNER="${OWNER:-dry-run-user}"
  echo "[dry-run] would create public repo $OWNER/$REPO"
else
  out="$(gh_api GET /user)"; code="${out##*$'\n'}"; body="${out%$'\n'*}"
  [ "$code" = "200" ] || { echo "Token rejected (HTTP $code)."; exit 1; }
  OWNER="$(printf '%s' "$body" | grep -o '"login": *"[^"]*"' | head -1 | sed 's/.*: *"\(.*\)"/\1/')"
  echo "Authenticated as: $OWNER"
  payload=$(printf '{"name":"%s","description":"%s","private":false,"has_issues":true,"has_wiki":false}' "$REPO" "$DESC")
  out="$(gh_api POST /user/repos "$payload")"; code="${out##*$'\n'}"
  if [ "$code" = "201" ]; then echo "Repo created: https://github.com/$OWNER/$REPO"
  elif [ "$code" = "422" ]; then echo "Repo already exists - pushing to it."
  else echo "Could not create repo (HTTP $code):"; echo "${out%$'\n'*}" | head -c 600; exit 1; fi
fi

[ -d .git ] || git init -q
git symbolic-ref HEAD refs/heads/main 2>/dev/null || true
git config user.name  >/dev/null 2>&1 || git config user.name  "${OWNER}"
git config user.email >/dev/null 2>&1 || git config user.email "${OWNER}@users.noreply.github.com"
git add -A
git diff --cached --quiet || git commit -q -m "AI Web Agent v5: autonomous Chrome agent + Python agent + Batch Q&A"
git rev-parse HEAD >/dev/null 2>&1 || { echo "Nothing to commit"; exit 1; }

REMOTE="${WA_TEST_REMOTE:-https://github.com/$OWNER/$REPO.git}"
if [ "${DRY_RUN:-0}" = "1" ] && [ -z "${WA_TEST_REMOTE:-}" ]; then
  echo "[dry-run] would push to $REMOTE"; git log --oneline | head -3; exit 0
fi
if [ -n "${WA_TEST_REMOTE:-}" ]; then
  git push -q "$REMOTE" main:main || { echo "Push rejected: the remote has commits you do not have (for example edits made on GitHub)."; echo "Run: git pull --rebase origin main --allow-unrelated-histories   then run this script again."; exit 1; }
else
  B64="$(printf 'x-access-token:%s' "$TOKEN" | base64 | tr -d '\n')"
  GIT_TERMINAL_PROMPT=0 GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=http.extraheader GIT_CONFIG_VALUE_0="Authorization: Basic $B64" \
    git push -q "$REMOTE" main:main || { echo "Push rejected: the remote has commits you do not have (for example edits made on GitHub)."; echo "Run: git pull --rebase origin main --allow-unrelated-histories   then run this script again."; exit 1; }
  gh_api PUT "/repos/$OWNER/$REPO/topics" "{\"names\":$TOPICS}" >/dev/null || true
  git remote get-url origin >/dev/null 2>&1 || git remote add origin "$REMOTE"
fi
echo
echo "DONE: https://github.com/$OWNER/$REPO"
echo "Now revoke the token: https://github.com/settings/tokens"
