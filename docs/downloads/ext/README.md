# AI Web Agent

**Website: https://musman550.github.io/ai-web-agent/**  (3D walkthrough, live demo, install guide, Roman Urdu toggle)

Autonomous AI browser agent for Chrome (Manifest V3) **plus** a standalone Python agent (Playwright).
Give it a task in plain language - it inspects the page, plans, clicks, types, reads page code, recovers from failures and exports what it did as a replayable Python / Node / JSON script. Also includes **Batch Q&A**: paste many questions and auto-ask them on ChatGPT, Gemini, Claude, Grok, Perplexity, Copilot, DeepSeek or Mistral.

> Roman Urdu quick start: neeche "Install" dekhein, Settings mein API key daalein, kisi bhi site par task likhein.


## v6: Auto Messenger + one-command install
**Website:** https://musman550.github.io/ai-web-agent/  |  **Download:** https://musman550.github.io/ai-web-agent/downloads/ai-web-agent-extension.zip

### Auto Messenger (no API key)
Open a chat you are logged in to (Claude, ChatGPT, Gemini, Grok, Perplexity, DeepSeek, Mistral, Poe, Meta AI, Qwen, Kimi, HuggingChat... any other chat page works in *generic mode* through the popup), click the extension icon -> **Auto Messenger**:
- write your **custom messages** (one per line; in order or random; variables `{n} {date} {time} {rand} {prev}`),
- set the **seconds before the next message** (min/max for a random gap; `0` is allowed), **start after**, **max messages** (0 = unlimited),
- **Start**: it types the message, presses Enter, waits for the reply, then shows a **countdown** (popup + floating on-page timer + tab title) and repeats,
- **Pause / Resume, Send now, Stop**; log export (TXT/JSON/CSV).
It waits for you to log in if the chat box is missing, detects usage-limit replies (pause, or wait N minutes and retry), retries on errors, and resumes after a page reload.
Note: automating consumer chat websites can conflict with their terms and trigger limits - use realistic delays, and the official API for serious work.


### One-click install: Chrome Web Store (what you asked for)
Chrome's own prompt - **"Add AI Web Agent? [Add extension] [Cancel]"** - exists only for extensions published on the Chrome Web Store. Everything for that is prepared in `store/`:
- `store/ai-web-agent-store.zip` (Web Store edition: no `debugger` permission, eval/cdp/upload disabled) - rebuild with `bash scripts/build_store.sh`
- `store/LISTING.md` (name, description, permission justifications, data disclosures), `store/screenshots/*` (1280x800 + promo tile), `docs/privacy.html` (privacy policy URL)
- `store/PUBLISH_GUIDE.md` - step by step (needs your Google developer account, one-time $5, then a review)
- After approval: `bash scripts/set_store_url.sh "<store url>"` and push - the website's **Install** button then opens the Store page (Yes / No -> Add to Chrome).

Until it is published, the website's **Install** button shows *"Install AI Web Agent? Yes / No"*. **Yes** opens your browser's folder picker ("Edit files?" is the only permission) and the page **writes the whole extension into that folder itself** (File System Access API: no ZIP, no unzip). Then only Chrome's own two clicks remain (Developer mode, Load unpacked), and the page **detects the extension automatically** (it refreshes once when you come back to the tab) and turns into *Installed*. Browsers without that API fall back to the ZIP download. Re-running it updates the files in place (then press the reload arrow on the extension card). The GitHub edition (this repo) keeps the extra `debugger`-based features (trusted input, eval, upload).

### Manual install (Chrome does not allow silent installs outside the Web Store)
- Download the ZIP from the website, unzip, `chrome://extensions` -> Developer mode -> Load unpacked.
- Or run the installer (it downloads, unpacks to `~/AI-Web-Agent`, copies the path to the clipboard and opens `chrome://extensions`; you click *Load unpacked* once):
  - macOS/Linux: `curl -fsSL https://musman550.github.io/ai-web-agent/downloads/install-mac-linux.sh | bash`
  - Windows: download and double-click `install-windows.bat`
- Updates: the popup shows an *Update available* banner when `docs/version.json` has a newer version; re-run the installer and press Reload on the extension card.
- Maintainers: `bash scripts/build_release.sh` rebuilds `docs/downloads/ai-web-agent-extension.zip` and `docs/version.json`.

## Features
- **Any website, any task**: page snapshot (interactive elements, forms, shadow DOM, hidden checkboxes, contenteditable), multi-action batches, self-correction.
- **Autonomous brain**: plan + memory + history digest, escalating recovery (warning -> deep inspect with page code and screenshot -> new strategy -> diagnostic), unlimited steps (`maxSteps = 0`), resume after interruption.
- **Inspect everything**: `page_info` (forms, scripts, frameworks, storage keys, recent API calls), `get_source`, `eval`, `http`, raw `cdp`.
- **Trusted input**: real mouse/keyboard through the Chrome debugger (`isTrusted=true`), synthetic fallback when something overlays the target. File upload, multi-tab.
- **Secrets stay local**: your instructions use variable *names* (`{{email}}`, `{{password}}`); the extension types the values. Password fields and secret-named variables are masked in everything the model reads (a non-secret value such as an email can still appear in page text once typed). `{{random_password}}` / `{{random_username}}` are generated for you.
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

<!-- BRANDING:START -->

---

🌐 Website: [musfiraai.com](https://musfiraai.com/)

* ▶️ YouTube: [Automate With Musfira AI](https://www.youtube.com/@automatewithmusfiraai)
* 💼 LinkedIn: [Musfira AI](https://www.linkedin.com/in/musfira-ai-b3218b39b)
* 📸 Instagram: [@musma_n55](https://instagram.com/musma_n55)

<!-- BRANDING:END -->
