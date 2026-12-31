import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${BRAND}: live run sheets for event planners`, template: `%s | ${BRAND}` },
  description: "Turn planning notes into a live run sheet. Every vendor gets their own link and ticks off tasks on the day.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
