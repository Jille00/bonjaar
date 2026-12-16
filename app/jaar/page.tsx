import type { Metadata } from "next";
import { OwnYear } from "@/components/own-year";

export const metadata: Metadata = {
  title: "Jouw jaar | Bonjaar",
  robots: { index: false },
};

export default function YearPage() {
  return <OwnYear />;
}
