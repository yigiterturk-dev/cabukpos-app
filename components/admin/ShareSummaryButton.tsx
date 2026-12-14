"use client";
// Günün özetini WhatsApp'ta paylaş: destekleyen cihazda yerel paylaşım, yoksa wa.me bağlantısı.
import { Share2 } from "lucide-react";
import { buttonClass } from "@/components/ui";

export function ShareSummaryButton({ text }: { text: string }) {
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
    } catch { /* kullanıcı vazgeçti ya da paylaşım yok → wa.me */ }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };
  return (
    <button type="button" onClick={() => void share()} className={buttonClass("secondary")} aria-label="Günün özetini WhatsApp'ta paylaş">
      <Share2 aria-hidden className="size-4" />Özeti paylaş
    </button>
  );
}
