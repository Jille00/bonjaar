// Runs on the Bonjaar site. When the page says it is ready, pass on the receipts, if there are any.
window.addEventListener("message", async (event) => {
  if (event.source !== window || event.origin !== location.origin) return;
  if (event.data?.type !== "bonjaar:ready") return;
  const payload = await chrome.runtime.sendMessage({ type: "get-receipts" });
  if (payload) window.postMessage({ type: "bonjaar:receipts", payload }, location.origin);
});
