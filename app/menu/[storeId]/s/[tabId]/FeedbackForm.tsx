"use client";
// Sipariş sonrası müşteri puanı: 1–5 yıldız + isteğe bağlı not.
import { useState } from "react";
import { Star } from "lucide-react";

export function FeedbackForm({ storeId }: { storeId: string }) {
  const [rating, setRating] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  if (done) {
    return (
      <section className="mt-6 rounded-[18px] border border-ok/30 bg-ok-soft p-5 text-center" role="status" aria-live="polite">
        <p className="font-semibold text-ok">Teşekkürler, geri bildirimin kaydedildi.</p>
      </section>
    );
  }
  const submit = async () => {
    if (rating < 1) { setError("Önce yıldız seç."); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ storeId, rating, note }), signal: AbortSignal.timeout(8000) });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && j.ok) { setDone(true); return; }
      setError(j.error ?? "Kaydedilemedi; tekrar dene.");
    } catch {
      setError("Bağlantı kurulamadı; tekrar dene.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label="Deneyim puanı" className="mt-6 rounded-[18px] border border-line bg-surface p-5 text-center shadow-card">
      <p className="text-sm font-medium text-ink">Deneyimin nasıldı?</p>
      <div role="group" aria-label="1 ile 5 arasında puan" className="mt-3 flex justify-center gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} yıldız`} aria-pressed={rating === n} onClick={() => { setRating(n); setError(null); }} className={`press grid size-12 place-items-center rounded-xl border outline-none transition-colors focus-visible:ring-4 focus-visible:ring-brand-ring/60 ${rating >= n ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface text-muted hover:bg-surface-2"}`}>
            <Star aria-hidden className={`size-6 ${rating >= n ? "fill-current" : ""}`} />
          </button>
        ))}
      </div>
      <label className="mt-3 block text-left text-xs font-medium text-muted">Not (isteğe bağlı)
        <textarea value={note} onChange={(e) => { setNote(e.target.value); setError(null); }} maxLength={500} rows={2} placeholder="Bir şey söylemek ister misin?" className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60 lg:text-sm" />
      </label>
      {error && <p role="alert" aria-live="assertive" className="mt-2 text-sm text-bad">{error}</p>}
      <button type="button" onClick={() => void submit()} disabled={busy || rating < 1} className="mt-3 min-h-12 w-full rounded-xl bg-brand-action px-4 font-semibold text-white outline-none hover:bg-brand-action-hover focus-visible:ring-4 focus-visible:ring-brand-ring/60 disabled:opacity-40">
        {busy ? "Gönderiliyor…" : "Gönder"}
      </button>
    </section>
  );
}
