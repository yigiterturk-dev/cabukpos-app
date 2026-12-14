"use client";
// İlk kullanım ipuçları: salon ekranının üstünde bir kez görünen, kapatılabilir şerit.
// Akışı engellemez (personel hemen çalışmaya başlayabilir), "Anladım" ile cihazda saklanır.
import { useEffect, useState } from "react";
import { Check, Lightbulb } from "lucide-react";

const KEY = "cabukpos-ilk-kullanim-v1";

export function FirstRunTips({ tenant, role }: { tenant: string; role: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (role !== "kasa" && role !== "garson") return;
    const timer = window.setTimeout(() => {
      try { if (localStorage.getItem(KEY)) return; } catch { return; }
      setShow(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [role]);
  if (!show) return null;
  const close = () => {
    setShow(false);
    try { localStorage.setItem(KEY, "1"); } catch { /* özel mod */ }
  };
  const steps = role === "garson"
    ? ["Masaya dokun, ürüne dokun", "Adet seç, Mutfağa gönder", "Hazır olunca masada “hazır” görünür"]
    : ["Masaya dokun, hesabı gör", "Hesabı kapat → Nakit ya da Kart", "İnternet gerekmez; fişler sonra gönderilir"];
  return (
    <section aria-label="İlk kullanım ipuçları" className="mx-auto mt-3 w-full max-w-5xl px-4">
      <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-brand/25 bg-brand-soft/60 px-4 py-3">
        <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-surface text-brand"><Lightbulb className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{role === "garson" ? "Garson ekranı hazır" : "Kasa hazır"} <span className="font-normal text-muted">· {tenant}</span></p>
          <ol className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
            {steps.map((step, i) => (
              <li key={step} className="flex min-w-0 items-baseline gap-1.5"><span className="tabular text-xs font-semibold text-brand">{i + 1}</span><span className="break-words">{step}</span></li>
            ))}
          </ol>
        </div>
        <button type="button" onClick={close} className="press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-surface px-3 text-sm font-medium text-brand outline-none hover:bg-surface-2 focus-visible:ring-4 focus-visible:ring-brand-ring/60">
          <Check aria-hidden className="size-4" />Anladım
        </button>
      </div>
    </section>
  );
}
