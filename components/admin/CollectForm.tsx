"use client";
// Cari tahsilat formu: tutar yaz, tahsil et; bakiye yenilenir.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { parseTL } from "@/lib/core/money";
import { collectDebt } from "@/lib/admin/cari-actions";

export function CollectForm({ customerId, balance }: { customerId: string; balance: number }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const submit = () => {
    setError(null);
    setOk(false);
    const k = parseTL(value);
    if (k === null || k <= 0) { setError("Tutar geçersiz (ör. 250,00)."); return; }
    if (k > balance) { setError(`Bakiye ${(balance / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} ₺; fazlasını tahsil edemezsin.`); return; }
    start(async () => {
      const r = await collectDebt(customerId, k, value.trim());
      if (r.error) { setError(r.error); return; }
      setValue("");
      setOk(true);
      router.refresh();
    });
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex flex-wrap items-center gap-2">
      <input value={value} onChange={(e) => { setValue(e.target.value); setError(null); setOk(false); }} inputMode="decimal" maxLength={12} placeholder="Tutar" aria-label="Tahsilat tutarı" disabled={pending} className="min-h-11 w-28 rounded-lg border border-line bg-surface px-2 text-right text-sm tabular outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60 disabled:opacity-60" />
      <button type="submit" disabled={pending || !value.trim()} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-brand-action px-3 text-sm font-medium text-white outline-none hover:bg-brand-action-hover focus-visible:ring-4 focus-visible:ring-brand-ring/60 disabled:opacity-40">
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-4" />}Tahsil et
      </button>
      {error && <span role="alert" className="text-xs text-bad">{error}</span>}
      {ok && <span role="status" className="text-xs text-ok">Tahsilat kaydedildi.</span>}
    </form>
  );
}
