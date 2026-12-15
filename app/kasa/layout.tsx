import type { Metadata } from "next";
import { KasaToaster } from "@/components/kasa/KasaToast";

export const metadata: Metadata = { title: "Kasa · menemen." };

export default function KasaLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col bg-canvas">{children}<KasaToaster /></div>;
}
