// Runs only on the project website. Lets the page know the extension is installed (for the install wizard).
(() => {
  try {
    const v = chrome.runtime.getManifest().version;
    document.documentElement.setAttribute('data-ai-web-agent', v);
    const fire = () => window.dispatchEvent(new Event('ai-web-agent-installed'));
    fire();
    window.addEventListener('ai-web-agent-ping', fire);
  } catch (e) { /* extension context gone */ }
})();
