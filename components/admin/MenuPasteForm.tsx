"use client";
// Menü metnini yapıştır → satırları önizle → ürünlere aktar. Kategoriler ada göre bulunur/oluşturulur.
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardPaste, Loader2 } from "lucide-react";
import { parseMenuText } from "@/lib/core/menu-paste";
import { importPastedProducts, type PasteImportState } from "@/lib/admin/catalog-actions";
import { Button, Field, Textarea } from "@/components/ui";

const SAMPLE = `Çorbalar:
Mercimek 85
Ezogelin 85,00 TL

Ana Yemekler
Adana Kebap - 320
İskender 320,00
Lahmacun;85

İçecekler
Ayran 25
Şalgam 30
Türk Kahvesi 60`;

const TL = (k: string) => `${(Number(k) / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;

export function MenuPasteForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [state, setState] = useState<PasteImportState | null>(null);
  const [pending, start] = useTransition();
  const parsed = useMemo(() => parseMenuText(text), [text]);
  const importRows = () => {
    setState(null);
    start(async () => {
      const r = await importPastedProducts(JSON.stringify(parsed.rows));
      setState(r);
      if (r.imported && r.imported > 0) {
        setText("");
        router.refresh();
      }
    });
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">Menünü buraya yapıştır: her satırda <span className="font-medium text-ink">ürün adı ve fiyat</span> olsun. Kategori başlıkları (ör. “Çorbalar:”) altındaki ürünleri gruplar. Fiyatlar KDV dahil %10 varsayılır; sonra ürünlerden düzeltebilirsin.</p>
      <Field label="Menü metni" hint="En fazla 300 satır">
        <Textarea name="menu" rows={10} value={text} onChange={(e) => { setText(e.target.value); setState(null); }} placeholder={SAMPLE} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" className="min-h-11" onClick={() => { setText(SAMPLE); setState(null); }} disabled={pending}>Örnek doldur</Button>
        <Button type="button" variant="ghost" className="min-h-11" onClick={() => { setText(""); setState(null); }} disabled={pending || !text}>Temizle</Button>
        {text.trim() && <span className="text-xs text-muted">{parsed.rows.length} ürün · {parsed.problems.length} sorunlu satır</span>}
      </div>

      {parsed.rows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-line">
          <ul className="max-h-64 divide-y divide-line overflow-y-auto bg-surface text-sm">
            {parsed.rows.map((row, i) => (
              <li key={`${row.name}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0 truncate"><span className="font-medium">{row.name}</span>{row.category && <span className="text-muted"> · {row.category}</span>}</span>
                <span className="tabular shrink-0">{TL(row.price)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {parsed.problems.length > 0 && (
        <div className="rounded-xl border border-warn/30 bg-warn-soft px-3 py-2 text-sm text-warn">
          <p className="font-medium">Aktarılmayacak satırlar</p>
          <ul className="mt-1 space-y-0.5 text-xs">
            {parsed.problems.slice(0, 6).map((p, i) => <li key={i} className="break-words">“{p.line}” — {p.reason}</li>)}
            {parsed.problems.length > 6 && <li>… {parsed.problems.length - 6} satır daha</li>}
          </ul>
        </div>
      )}

      {state?.error && <p role="alert" aria-live="assertive" className="rounded-xl border border-bad/30 bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
      {state?.imported !== undefined && (
        <div role="status" aria-live="polite" className="rounded-xl border border-ok/30 bg-ok-soft px-3 py-2 text-sm text-ok">
          <p>{state.imported} ürün eklendi.{state.skipped && state.skipped.length > 0 ? ` ${state.skipped.length} ürün zaten vardı: ${state.skipped.slice(0, 5).join(", ")}${state.skipped.length > 5 ? "…" : ""}` : ""}</p>
        </div>
      )}

      <Button type="button" onClick={importRows} disabled={pending || parsed.rows.length === 0} className="min-h-12">
        {pending ? <><Loader2 aria-hidden className="size-4 animate-spin" />Aktarılıyor…</> : <><ClipboardPaste aria-hidden className="size-4" />{parsed.rows.length} ürünü aktar</>}
      </Button>
    </div>
  );
}
