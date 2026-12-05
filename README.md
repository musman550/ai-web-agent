# AI Web Agent

**Website: https://musman550.github.io/ai-web-agent/**  (3D walkthrough, live demo, install guide, Roman Urdu toggle)

Autonomous AI browser agent for Chrome (Manifest V3) **plus** a standalone Python agent (Playwright).
Give it a task in plain language - it inspects the page, plans, clicks, types, reads page code, recovers from failures and exports what it did as a replayable Python / Node / JSON script. Also includes **Batch Q&A**: paste many questions and auto-ask them on ChatGPT, Gemini, Claude, Grok, Perplexity, Copilot, DeepSeek or Mistral.

> Roman Urdu quick start: neeche "Install" dekhein, Settings mein API key daalein, kisi bhi site par task likhein.

## Features
- **Any website, any task**: page snapshot (interactive elements, forms, shadow DOM, hidden checkboxes, contenteditable), multi-action batches, self-correction.
- **Autonomous brain**: plan + memory + history digest, escalating recovery (warning -> deep inspect with page code and screenshot -> new strategy -> diagnostic), unlimited steps (`maxSteps = 0`), resume after interruption.
- **Inspect everything**: `page_info` (forms, scripts, frameworks, storage keys, recent API calls), `get_source`, `eval`, `http`, raw `cdp`.
- **Trusted input**: real mouse/keyboard through the Chrome debugger (`isTrusted=true`), synthetic fallback when something overlays the target. File upload, multi-tab.
- **Secrets stay local**: the model only sees variable *names* (`{{email}}`, `{{password}}`); values are filled in by the extension. `{{random_password}}` / `{{random_username}}` are generated for you.
- **Export**: Playwright Python, Playwright Node, or macro JSON (re-run with no AI).
- **Queue / schedule**: several tasks in sequence, delayed or repeating.
- **Any LLM**: Anthropic API or any OpenAI-compatible endpoint (OpenAI, OpenRouter, Gemini OpenAI-compat, Ollama...).
- **Standalone Python agent**: same brain without the extension; optional `--allow-code` lets it write and run Python/shell in a work dir.

## Install (extension)
1. Download / clone this repo.
2. `chrome://extensions` -> Developer mode -> **Load unpacked** -> select the repo folder.
3. Click the toolbar icon -> **Open Agent panel** -> **Settings**: API key, model (default `claude-sonnet-5-5`), variables JSON, Save.
4. Open any website, write a task in **Agent**, Run (grant "all sites" access the first time).

No API key? **Inspect**, **Macro** and **Batch Q&A** (works inside your logged-in chat tab) still work; Agent mode needs an LLM (API key or a local model such as Ollama).

## Standalone Python agent
```bash
cd python
pip install -r requirements.txt && playwright install chromium
export ANTHROPIC_API_KEY=sk-ant-...        # or: --provider openai --base-url ... --api-key ...
python web_agent.py "go to https://example.com and tell me the heading"
python web_agent.py "create an account on https://SITE" --vars vars.json --export run.py
python web_agent.py --macro steps.json --vars vars.json     # no AI
```
`vars.json`: `{"email": "...", "password": "...", "phone": "..."}` (never commit it - it is git-ignored).

## Actions the model can use
`click type select check press scroll hover upload goto back new_tab tabs switch_tab close_tab wait wait_for extract page_info get_source screenshot eval http cdp ask_user done fail` (+ `run_python shell write_file read_file` in the Python agent with `--allow-code`).

## Responsible use
- The agent does **not** solve or bypass CAPTCHAs, bot checks, 2FA/OTP or emailed codes - it pauses and asks you.
- Use it only on accounts and sites you own or are allowed to automate; respect each site's terms of service and applicable laws. No bulk / fake-account creation features are included.
- API keys and variables are stored in `chrome.storage.local` in plain text on your machine.
- Page content is treated as untrusted (prompt-injection guard in the system prompt), but an autonomous agent can still make mistakes: prefer test accounts, keep **Autopilot** off (Settings) when money or deletions are involved.

## Limits
Cross-origin iframes (payment / CAPTCHA widgets) are not inspected; closed shadow DOM is invisible; `chrome://` pages and the Web Store cannot be controlled. While trusted input is active Chrome shows a "being debugged" banner; if DevTools is open on that tab the agent falls back to synthetic events.

## Project layout
```
docs/index.html   # project website (GitHub Pages, single file, no dependencies)
manifest.json  background.js  agent_page.js  agent.html/js/css  exporter.js
popup.html/js/css  content.js  shared.js        # Batch Q&A
python/web_agent.py  python/agent_page.js  python/replay_head.py
```

## Testing
The page library, agent loop, Python agent and UI were exercised against a real Chromium with a scripted fake LLM (signup form with controlled inputs, hidden checkbox, shadow DOM, CAPTCHA widget, overlay click, file upload, resume, queue). Loading the unpacked extension in a real Chrome profile and real LLM replies are not covered - please open an issue with the service-worker console output if something breaks.

## License
MIT
