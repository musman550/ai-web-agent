# Chrome Web Store listing kit (copy-paste)

Upload: `store/ai-web-agent-store.zip`  (manifest.json is at the zip root; rebuild with `bash scripts/build_store.sh`)

## Store listing
- **Name:** AI Web Agent + Auto Messenger
- **Summary (max 132 chars):** Autonomous AI browser agent + Auto Messenger: custom messages on a countdown timer on Claude, ChatGPT, Gemini. No API key needed.
- **Category:** Productivity
- **Language:** English
- **Homepage URL:** https://musman550.github.io/ai-web-agent/
- **Support URL:** https://github.com/musman550/ai-web-agent/issues
- **Privacy policy URL:** https://musman550.github.io/ai-web-agent/privacy.html
- **Visibility:** Public

## Description
AI Web Agent turns your browser into an assistant that can do the clicking and typing for you.

AUTO MESSENGER (no API key)
- Write your own messages once. The extension types them into the AI chat you already have open (Claude, ChatGPT, Gemini, Grok, Perplexity, DeepSeek, Mistral and other chat pages), presses Enter, waits for the reply, then counts down before sending the next one.
- You see the countdown in the popup, in a draggable timer on the page and in the tab title. Choose the seconds between messages (even 0), in-order or random, a message limit or unlimited.
- Pause, Send now, Stop. It waits for you to log in, detects usage-limit replies (pause, or wait and retry) and continues after a page reload.
- Use variables like {n}, {date}, {time}, {rand} and {prev} (the previous reply).

AI WEB AGENT (bring your own AI)
- Describe a task in plain words. The agent inspects the page, plans, clicks, types, scrolls, switches tabs, reads results and finishes the job, recovering from mistakes on its own.
- Works with Claude, any OpenAI-compatible API (OpenAI, OpenRouter, Gemini) or a local model through Ollama - you add your own key in Settings.
- Your personal data stays in variables: the model refers to {{email}}, the extension types the real value. Passwords are masked. CAPTCHAs, bot checks and two-factor prompts are never bypassed - it pauses and asks you.
- Export what the agent did as a Playwright Python script, a Node script or a macro JSON, and replay it later with no AI.

ALSO INCLUDED
- Page inspector (elements, forms, scripts), macro runner, bulk Q&A with TXT/MD/JSON/CSV export, task queue and schedule.

PRIVACY
No analytics, no tracking, no developer servers. Settings, keys and logs stay in your browser. See the privacy policy link.

Open source (MIT): https://github.com/musman550/ai-web-agent

Note: automating third-party websites may be restricted by their terms. Use realistic delays and follow the rules of the sites you use.

## Single purpose (dashboard field)
Automate tasks in the user's own browser tabs - typing and sending messages in AI chat pages on a timer, and carrying out user-described tasks on web pages - under the user's direct control.

## Permission justifications (dashboard field per permission)
- **storage / unlimitedStorage:** save the user's settings, messages, variables and run logs locally.
- **activeTab:** operate only on the tab the user opens the popup or side panel on.
- **scripting:** inject the packaged page scripts into the tab the user is automating.
- **tabs:** read the URL/title of tabs to detect the AI chat site, switch between tabs during a task and open the install/update page.
- **sidePanel:** the Agent panel UI.
- **alarms:** the optional task queue / schedule feature.
- **Host permissions (AI chat sites):** the content script that types messages and reads replies runs on these chat sites for Auto Messenger.
- **Optional host permission (all sites):** requested at run time only when the user starts the Agent / Inspect on a page, so it can read and operate that page.
- **Content script on musman550.github.io/ai-web-agent:** lets the project website show "Installed" after installation (sets one page attribute; sends nothing).

## Remote code
"Does your extension use remote code?" -> **No.** All code is packaged. The Web Store edition disables eval / debugger features.

## Data usage disclosures (privacy practices tab)
Select what applies and be generous when unsure:
- **Website content** (page text is sent to the AI provider the user configures when they run the Agent).
- **Authentication information** (the user's own API key, stored locally and sent only to the provider they chose).
Certify: not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used for creditworthiness or lending.

## Images (generated in store/screenshots)
- Screenshots 1280x800: `01-auto-messenger.png`, `02-popup.png`, `03-agent-panel.png`
- Small promo tile 440x280: `promo-small.png`
- Icon 128x128: `icons/icon128.png` (already inside the zip)

## Honest heads-up about review
The Web Store reviews broad host access and automation tools carefully. If it is rejected, the reviewer's email says why; common asks are a clearer single-purpose statement, narrower permissions or a better privacy policy. This edition already removes the `debugger` permission and eval.
