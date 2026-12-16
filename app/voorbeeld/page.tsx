import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Story } from "@/components/story";
import { samplePayload } from "@/lib/wrapped/sample";
import { computeStats } from "@/lib/wrapped/stats";

export const metadata: Metadata = { title: "Voorbeeld | Bonjaar" };

export default function ExamplePage() {
  const stats = computeStats(samplePayload());
  if (!stats) notFound();
  return <Story stats={stats} example />;
}
