// Runs in an ah.nl tab, on request. Reads receipts with the visitor's own session and only
// ever sends read queries. The payload shape is described in lib/wrapped/types.ts.
(() => {
  // The popup can inject this file again while an earlier run is still going.
  if (window.bonjaarRunning) return;
  window.bonjaarRunning = true;

  const PAGE_SIZE = 100;
  const CONVERT_BATCH = 50;
  const PRODUCT_BATCH = 20;
  /** Looking up every product of a heavy shopper adds minutes and hardly changes the result. */
  const MAX_PRODUCTS = 400;
  /** The app saves after every batch, so an interrupted import can continue later. */
  const RECEIPT_BATCH = 40;
  const PAUSE_MS = 200;

  class CollectError extends Error {
    constructor(code) {
      super(code);
      this.code = code;
    }
  }

  // Chrome slows timers down in background tabs, where waiting for each response is pause enough.
  const pause = (ms) =>
    document.hidden ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms));

  async function query(text, variables = {}) {
    const response = await fetch("/gql", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: text, variables }),
    });
    if (response.status === 401) throw new CollectError("login");
    // Being told to stop means stop: no retries.
    if (response.status === 403 || response.status === 429) throw new CollectError("blocked");
    if (!response.ok) throw new CollectError("unavailable");
    const { data, errors } = await response.json();
    return { ...data, failed: Boolean(errors?.length) };
  }

  const aliases = (ids, field) => `query Products { ${ids.map((id, i) => `a${i}: ${field(id)}`).join(" ")} }`;

  const chunks = (list, size) =>
    Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

  async function listReceipts() {
    const all = new Map();
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const data = await query(
        `query FetchPosReceipts($offset: Int!, $limit: Int!) {
          posReceiptsPage(pagination: { offset: $offset, limit: $limit }) {
            posReceipts { id dateTime totalAmount { amount } storeAddress { street city postalCode } }
          }
        }`,
        { offset, limit: PAGE_SIZE },
      );
      // Without a login the page is null instead of empty. After an error we can't tell why it is.
      if (!data.posReceiptsPage) throw new CollectError(data.failed || offset > 0 ? "unavailable" : "login");
      const page = data.posReceiptsPage.posReceipts ?? [];
      // A new receipt moves the others along, so one can be on two pages.
      for (const receipt of page) all.set(receipt.id, receipt);
      if (page.length < PAGE_SIZE) return [...all.values()];
      await pause(PAUSE_MS);
    }
  }

  const storeOf = ({ storeAddress: store }) =>
    store?.postalCode
      ? { street: store.street ?? "", city: store.city ?? "", postalCode: store.postalCode }
      : null;

  const withoutDetails = (item) => ({
    date: item.dateTime,
    total: item.totalAmount?.amount ?? 0,
    discount: 0,
    store: storeOf(item),
    products: [],
  });

  async function readReceipt(item) {
    const { posReceiptDetails: details } = await query(
      `query FetchReceipt($id: String!) {
        posReceiptDetails(id: $id) {
          discountTotal { amount }
          products { id quantity name amount { amount } }
        }
      }`,
      { id: item.id },
    );
    if (!details) return null;
    return {
      ...withoutDetails(item),
      discount: Math.abs(details.discountTotal?.amount ?? 0),
      products: (details.products ?? []).map((product) => ({
        id: Number(product.id) || 0,
        name: product.name ?? "",
        quantity: product.quantity ?? 1,
        amount: product.amount?.amount ?? 0,
        category: null,
      })),
    };
  }

  /** A few gaps are fine and shown to the visitor. Many mean that something broke. */
  const tooManyMissing = (missing, total) => missing > 5 && missing > total * 0.1;

  const readOrSkip = (item) =>
    readReceipt(item).catch((error) => {
      if (error.code === "blocked" || error.code === "login") throw error;
      return null;
    });

  /**
   * Replaces till names like "AH BIO BROC" with the webshop name, and adds the category.
   * Products that were looked up before are taken from `known`.
   */
  async function nameProducts(receipts, onBatch, known = new Map()) {
    const counts = new Map();
    for (const { id, quantity } of receipts.flatMap((r) => r.products)) {
      if (id > 0 && !known.has(id)) counts.set(id, (counts.get(id) ?? 0) + quantity);
    }
    const tillIds = [...counts].sort((a, b) => b[1] - a[1]).slice(0, MAX_PRODUCTS).map(([id]) => id);

    const webshopIds = new Map();
    for (const batch of chunks(tillIds, CONVERT_BATCH)) {
      const data = await query(aliases(batch, (id) => `productConvertId(sourceId: ${id})`));
      batch.forEach((id, i) => data[`a${i}`] > 0 && webshopIds.set(id, data[`a${i}`]));
      await pause(PAUSE_MS);
    }

    const batches = chunks([...webshopIds], PRODUCT_BATCH);
    for (const [done, batch] of batches.entries()) {
      const data = await query(aliases(batch, ([, id]) => `product(id: ${id}) { title category }`));
      batch.forEach(([tillId], i) => data[`a${i}`] && known.set(tillId, data[`a${i}`]));
      onBatch((done + 1) / batches.length);
      await pause(PAUSE_MS);
    }

    for (const product of receipts.flatMap((r) => r.products)) {
      const match = known.get(product.id);
      if (!match) continue;
      product.name = match.title || product.name;
      product.category = match.category || null;
    }
  }

  const yearOf = (iso) =>
    Number(new Intl.DateTimeFormat("en", { timeZone: "Europe/Amsterdam", year: "numeric" }).format(new Date(iso)));

  async function collect(year, withPrevious, onProgress) {
    const list = await listReceipts();
    const years = withPrevious ? [year, year - 1] : [year];
    // The chosen year goes first, because that's the one people came for.
    const wanted = years.flatMap((wantedYear) => list.filter((r) => yearOf(r.dateTime) === wantedYear));
    const receipts = [];
    let missing = 0;
    let missingThisYear = 0;

    for (const [i, item] of wanted.entries()) {
      const receipt = await readOrSkip(item);
      if (receipt) receipts.push(receipt);
      else {
        // The list already has the date and the total, so the visit and the amount still count.
        receipts.push(withoutDetails(item));
        missing += 1;
        if (yearOf(item.dateTime) === year) missingThisYear += 1;
      }
      if (tooManyMissing(missing, wanted.length)) throw new CollectError("unavailable");
      onProgress(((i + 1) / wanted.length) * 0.9);
      await pause(PAUSE_MS);
    }

    // Nicer names are a bonus, so the story goes on without them.
    await nameProducts(receipts, (part) => onProgress(0.9 + part * 0.1)).catch((error) => {
      console.warn("Bonjaar: productnamen ophalen mislukt", error);
    });

    const inYear = (wantedYear) => receipts.filter((r) => yearOf(r.date) === wantedYear);
    return {
      version: 1,
      year,
      missing: missingThisYear,
      historyStart: list.reduce((oldest, r) => (!oldest || r.dateTime < oldest ? r.dateTime : oldest), null),
      previous: list
        .filter((r) => yearOf(r.dateTime) === year - 1)
        .map((r) => ({ date: r.dateTime, total: r.totalAmount?.amount ?? 0 })),
      receipts: inYear(year),
      ...(withPrevious && { previousReceipts: inYear(year - 1) }),
    };
  }

  /** For the iPhone app: every receipt that it doesn't have yet, newest first, in batches. */
  async function collectNew(savedIds, onProgress, onBatch, onStores) {
    const saved = new Set(savedIds);
    const list = await listReceipts();
    // Receipts that were saved before the app knew about stores get theirs from the list.
    onStores(Object.fromEntries(list.filter((r) => saved.has(r.id) && storeOf(r)).map((r) => [r.id, storeOf(r)])));
    const wanted = list
      .filter((r) => !saved.has(r.id))
      .sort((a, b) => Date.parse(b.dateTime) - Date.parse(a.dateTime));
    const known = new Map();
    let missing = 0;
    let done = 0;

    for (const items of chunks(wanted, RECEIPT_BATCH)) {
      const batch = [];
      for (const item of items) {
        const receipt = await readOrSkip(item);
        if (receipt) batch.push({ id: item.id, ...receipt });
        else missing += 1;
        if (tooManyMissing(missing, wanted.length)) throw new CollectError("unavailable");
        done += 1;
        onProgress(done / wanted.length);
        await pause(PAUSE_MS);
      }
      await nameProducts(batch, () => {}, known).catch((error) => {
        console.warn("Bonjaar: productnamen ophalen mislukt", error);
      });
      onBatch(batch);
    }
    return { missing };
  }

  const send = (message) => chrome.runtime.sendMessage(message);
  const onProgress = (progress) => send({ type: "progress", progress });

  chrome.storage.local
    .get(["year", "withPrevious", "savedIds"])
    .then(({ year, withPrevious, savedIds }) =>
      savedIds
        ? collectNew(
            savedIds,
            onProgress,
            (receipts) => send({ type: "batch", receipts }),
            (stores) => send({ type: "stores", stores }),
          )
        : collect(year, withPrevious, onProgress),
    )
    .then((payload) => send({ type: "done", payload }))
    .catch((error) => send({ type: "failed", code: error.code ?? "unavailable" }))
    .finally(() => {
      window.bonjaarRunning = false;
    });
})();
