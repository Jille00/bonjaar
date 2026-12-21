const SHOP = "https://www.ah.nl/";
const $ = (id) => document.getElementById(id);

const FAILURES = {
  login: "Je bent niet ingelogd op ah.nl. Log daar in en probeer het opnieuw.",
  blocked: "ah.nl laat ons even niet door. Probeer het over een uur opnieuw.",
  unavailable: "Je bonnen konden niet worden geladen. Controleer of je bent ingelogd op ah.nl, ververs de pagina en probeer het opnieuw.",
  closed: "Het ah.nl-tabblad is gesloten of ververst. Begin opnieuw en laat het open staan.",
  "too-big": "Je hebt te veel bonnen om in één keer te bewaren. Zet ‘Vergelijk met het jaar ervoor’ uit en probeer het opnieuw.",
};

async function findShopTab() {
  const tabs = await chrome.tabs.query({ url: `${SHOP}*` });
  return tabs.find((tab) => tab.active) ?? tabs[0];
}

async function render() {
  const { consent } = await chrome.storage.local.get("consent");
  $("consent").hidden = Boolean(consent);
  $("status").hidden = !consent;
  if (!consent) {
    for (const id of ["progress", "year-field", "previous-field", "start", "open-shop", "clear"]) $(id).hidden = true;
    return;
  }

  const { run, payload } = await chrome.storage.session.get(["run", "payload"]);
  const tab = await findShopTab();
  const busy = run?.status === "busy";

  $("progress").hidden = !busy;
  $("progress").value = run?.progress ?? 0;
  $("year-field").hidden = busy || !tab;
  $("previous-field").hidden = busy || !tab;
  $("start").hidden = busy || !tab;
  $("open-shop").hidden = busy || Boolean(tab);
  $("clear").hidden = busy || !payload;

  if (busy) $("status").textContent = "Je bonnen worden opgehaald. Laat het ah.nl-tabblad open staan.";
  else if (run?.status === "failed") $("status").textContent = FAILURES[run.code] ?? FAILURES.unavailable;
  else if (!tab) $("status").textContent = "Open ah.nl en log in om te beginnen.";
  else $("status").textContent = "We lezen alleen je kassabonnen. Ze blijven in je browser.";
}

function fillYears() {
  const now = new Date();
  // Until December, the last complete year makes the better story.
  const preferred = now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1;
  for (const year of [now.getFullYear(), now.getFullYear() - 1]) {
    $("year").add(new Option(year, year, false, year === preferred));
  }
}

$("start").addEventListener("click", async () => {
  const tab = await findShopTab();
  if (!tab) return render();
  await chrome.storage.local.set({ year: Number($("year").value), withPrevious: $("with-previous").checked });
  await chrome.storage.session.set({ run: { status: "busy", progress: 0, tabId: tab.id } });
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["collect.js"] });
  } catch {
    await chrome.storage.session.set({ run: { status: "failed", code: "unavailable" } });
  }
});

$("agree").addEventListener("click", async () => {
  await chrome.storage.local.set({ consent: true });
  await render();
});

$("open-shop").addEventListener("click", () => chrome.tabs.create({ url: `${SHOP}mijn` }));

$("clear").addEventListener("click", async () => {
  await chrome.storage.session.clear();
  await chrome.action.setBadgeText({ text: "" });
});

chrome.storage.session.onChanged.addListener(render);
$("privacy").href = chrome.runtime.getManifest().content_scripts[0].matches[0].replace("*", "privacy");
fillYears();
render();
