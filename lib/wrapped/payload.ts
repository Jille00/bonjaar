import type { WrappedPayload } from "./types.ts";

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const isDate = (v: unknown): v is string =>
  typeof v === "string" && !Number.isNaN(Date.parse(v));

function isProduct(v: unknown) {
  return (
    isObject(v) &&
    isNumber(v.id) &&
    typeof v.name === "string" &&
    isNumber(v.quantity) &&
    isNumber(v.amount) &&
    (v.category === null || typeof v.category === "string")
  );
}

function isStore(v: unknown) {
  return (
    isObject(v) &&
    typeof v.street === "string" &&
    typeof v.city === "string" &&
    typeof v.postalCode === "string"
  );
}

function isReceipt(v: unknown) {
  return (
    isObject(v) &&
    isDate(v.date) &&
    isNumber(v.total) &&
    isNumber(v.discount) &&
    (v.store == null || isStore(v.store)) &&
    Array.isArray(v.products) &&
    v.products.every(isProduct)
  );
}

export function isWrappedPayload(v: unknown): v is WrappedPayload {
  return (
    isObject(v) &&
    v.version === 1 &&
    isNumber(v.year) &&
    isNumber(v.missing) &&
    (v.historyStart === null || isDate(v.historyStart)) &&
    Array.isArray(v.previous) &&
    v.previous.every((p) => isObject(p) && isDate(p.date) && isNumber(p.total)) &&
    Array.isArray(v.receipts) &&
    v.receipts.every(isReceipt) &&
    (v.previousReceipts === undefined || (Array.isArray(v.previousReceipts) && v.previousReceipts.every(isReceipt)))
  );
}
