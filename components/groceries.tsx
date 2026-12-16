import type { ReactNode } from "react";

/** Flat groceries that stand on the belt. Each one is drawn on an 80 by 90 grid, resting on the bottom. */
const DRAWINGS = {
  milk: (
    <>
      <path d="M22 30 32 12h22l10 18v60H22z" fill="#fdfdff" />
      <path d="M32 6h22v8H32z" fill="#3b3fd8" />
      <path d="M22 50h42v22H22z" fill="#3b3fd8" />
    </>
  ),
  can: (
    <>
      <path d="M18 34h44v56H18z" fill="#d61f52" />
      <path d="M18 34h44v7H18zM18 83h44v7H18z" fill="#c9c6cc" />
      <circle cx="40" cy="62" r="12" fill="#ffd23f" />
    </>
  ),
  bread: (
    <>
      <path d="M6 90V58c-6-20 12-26 34-26s40 6 34 26v32z" fill="#c9762b" />
      <path d="m22 44 8 14M38 42l8 14M54 44l8 14" stroke="#ffd9a0" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  bottle: (
    <>
      <path d="M33 8h14v20c12 8 13 14 13 24v38H20V52c0-10 1-16 13-24z" fill="#0f5b3e" />
      <path d="M33 4h14v9H33z" fill="#ff8a1f" />
      <path d="M20 56h40v20H20z" fill="#bfe05a" />
    </>
  ),
  box: (
    <>
      <path d="M12 16h56v74H12z" fill="#ff8a1f" />
      <path d="M12 16h56v16H12z" fill="#35103a" />
      <ellipse cx="40" cy="64" rx="19" ry="11" fill="#fdfdff" />
    </>
  ),
  jar: (
    <>
      <path d="M18 40c0-6 4-8 8-10h28c4 2 8 4 8 10v42c0 5-3 8-8 8H26c-5 0-8-3-8-8z" fill="#b8651b" />
      <path d="M22 18h36v13H22z" fill="#fdfdff" />
      <path d="M18 50h44v22H18z" fill="#ffd23f" />
    </>
  ),
  cheese: (
    <>
      <path d="M2 64 62 34c10 4 16 14 16 30z" fill="#ffe27a" />
      <path d="M2 64h76v26H2z" fill="#ffd23f" />
      <circle cx="24" cy="78" r="6" fill="#d99a10" />
      <circle cx="54" cy="74" r="8" fill="#d99a10" />
    </>
  ),
  carrot: (
    <>
      <path d="M40 34c-10-8-10-20-6-30 4 4 6 8 6 12 2-6 6-10 12-12-2 10-2 22-12 30z" fill="#bfe05a" />
      <path d="M26 40c6-8 22-8 28 0 2 18-6 38-14 50-8-12-16-32-14-50z" fill="#ff8a1f" />
      <path d="M28 54h12M42 66h8" stroke="#c95f00" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  /** The bar you put behind your groceries for the next customer. */
  divider: (
    <>
      <path d="M4 68h72v22H4z" fill="#fdfdff" />
      <path d="M4 68h14v22H4zM62 68h14v22H62z" fill="#d61f52" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type GroceryKind = keyof typeof DRAWINGS;

export function Grocery({ kind, className }: { kind: GroceryKind; className?: string }) {
  return (
    <svg viewBox="0 0 80 90" className={className} aria-hidden="true">
      {DRAWINGS[kind]}
    </svg>
  );
}
