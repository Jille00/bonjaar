"use client";

import { useEffect, useState } from "react";
import { isWrappedPayload } from "@/lib/wrapped/payload";
import type { WrappedPayload } from "@/lib/wrapped/types";

export type OwnReceipts =
  | { status: "waiting" | "missing" | "invalid" }
  | { status: "ready"; payload: WrappedPayload };

/** Waits for the extension's bridge script to hand over the receipts. They stay in this tab's memory. */
export function useOwnReceipts(): OwnReceipts {
  const [receipts, setReceipts] = useState<OwnReceipts>({ status: "waiting" });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (event.data?.type !== "bonjaar:receipts") return;
      const { payload } = event.data;
      setReceipts(isWrappedPayload(payload) ? { status: "ready", payload } : { status: "invalid" });
    };
    window.addEventListener("message", onMessage);
    window.postMessage({ type: "bonjaar:ready" }, window.location.origin);
    const timeout = setTimeout(
      () => setReceipts((current) => (current.status === "waiting" ? { status: "missing" } : current)),
      2500,
    );
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timeout);
    };
  }, []);

  return receipts;
}
