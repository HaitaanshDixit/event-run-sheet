import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VendorPage } from "@/components/VendorPage";
import { vendorView } from "@/lib/events";

export const metadata: Metadata = { title: "Your schedule", robots: { index: false }, referrer: "no-referrer" };

export default async function Vendor({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await vendorView(token);
  if (!view) notFound();
  return <VendorPage token={token} initial={JSON.parse(JSON.stringify(view))} serverNow={Date.now()} />;
}
