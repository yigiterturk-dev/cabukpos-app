"use client";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";

const EVENT = "kasa-toast";

/** Ekranda kısa onay: "3 ürün mutfağa gönderildi" gibi. Her yerden çağrılır, kasa düzenindeki tek kutu gösterir. */
export function kasaToast(text: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: text }));
}

export function KasaToaster() {
  const [msg, setMsg] = useState<{ text: string; id: number } | null>(null);
  useEffect(() => {
    const on = (e: Event) => setMsg({ text: (e as CustomEvent<string>).detail, id: Date.now() });
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(null), 2600);
    return () => window.clearTimeout(t);
  }, [msg]);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4">
      {msg && (
        <p key={msg.id} className="kasa-toast inline-flex items-center gap-2.5 rounded-xl bg-ink px-4 py-3 text-sm font-medium text-canvas shadow-overlay">
          <Check aria-hidden className="size-4 text-ok-soft" strokeWidth={2.25} />{msg.text}
        </p>
      )}
    </div>
  );
}
