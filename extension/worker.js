// Keeps the state of the current run and hands finished receipts to the site.
// storage.session lives in memory only: closing Chrome clears it.

/** The manifest is the only place where the site's address is set. */
const SITE = chrome.runtime.getManifest().content_scripts[0].matches[0].replace(/\/\*$/, "");

const setBadge = (text) => {
  chrome.action.setBadgeBackgroundColor({ color: "#d61f52" });
  return chrome.action.setBadgeText({ text });
};

async function handle(message, sender) {
  const origin = sender.origin ?? (sender.url && new URL(sender.url).origin);
  const fromShop = origin === "https://www.ah.nl";
  const fromSite = origin === SITE;

  if (message.type === "progress" && fromShop) {
    await chrome.storage.session.set({ run: { status: "busy", progress: message.progress, tabId: sender.tab.id } });
    await setBadge(`${Math.floor(message.progress * 100)}%`);
  }
  if (message.type === "failed" && fromShop) {
    await chrome.storage.session.set({ run: { status: "failed", code: message.code } });
    await setBadge("!");
  }
  if (message.type === "done" && fromShop) {
    try {
      await chrome.storage.session.set({ payload: message.payload, run: { status: "done" } });
    } catch {
      // Chrome keeps at most 10 MB here. Without this the run would stay busy forever.
      await chrome.storage.session.set({ run: { status: "failed", code: "too-big" } });
      await setBadge("!");
      return null;
    }
    await setBadge("");
    await chrome.tabs.create({ url: `${SITE}/jaar` });
  }
  if (message.type === "get-receipts" && fromSite) {
    return (await chrome.storage.session.get("payload")).payload ?? null;
  }
  return null;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  handle(message, sender).then(respond, () => respond(null));
  return true;
});

// Leaving ah.nl or closing the tab ends the run, so the popup should not keep waiting for it.
async function stopRun(tabId) {
  const { run } = await chrome.storage.session.get("run");
  if (run?.status !== "busy" || run.tabId !== tabId) return;
  await chrome.storage.session.set({ run: { status: "failed", code: "closed" } });
  await setBadge("!");
}
chrome.tabs.onRemoved.addListener(stopRun);
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === "loading") stopRun(tabId);
});
