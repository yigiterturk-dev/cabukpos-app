"use client";
// Yazıcı yardımı: durum + 3 adım + test fişi. Ajan bu tarayıcıdan erişilebilirse test fişi yazar.
import { useState } from "react";
import { Printer, RefreshCw } from "lucide-react";
import { Dialog } from "@/components/ui";
import { Button } from "@/components/ui";
import { printSale, type AgentStatus } from "@/lib/offline/agent";
import type { Meta } from "@/lib/offline/state";
import type { ReceiptSale } from "@/lib/core/receipt";

const focus = "outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60";

export function PrinterHelp({ meta, cashierName, status, onRefresh }: { meta: Meta; cashierName: string | null; status: AgentStatus | null; onRefresh: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const agent = meta.agent;
  const reachable = Boolean(status?.reachable);
  const printers = status?.printers ?? [];
  const bad = !agent || !reachable || printers.length === 0 || printers.some((p) => p.ok === false) || (status?.failed.length ?? 0) > 0;
  const test = async () => {
    setBusy(true);
    setResult(null);
    const sale: ReceiptSale = {
      receiptNo: "TEST-0001",
      at: new Date().toISOString(),
      staffName: cashierName ?? "Test",
      lines: [{ productId: null, name: "Yazıcı testi", unitPrice: 100, qtyMilli: 1000, options: [], note: "Bağlantı çalışıyor." }],
      payments: [{ method: "nakit", amount: 100 }],
      total: 100,
      change: 0,
      vat: [{ rate: 10, gross: 100, net: 91, vat: 9 }],
    };
    try {
      const p = printSale(meta, sale);
      if (!p) { setResult({ ok: false, text: "Yazıcı tanımlı değil. Yönetim → Donanım'dan yazıcı ekle." }); return; }
      const r = await p;
      setResult(r.ok ? { ok: true, text: "Test fişi yazıcıya gönderildi." } : { ok: false, text: r.error ?? "Yazdırılamadı; kabloyu ve yazıcı adresini kontrol et." });
      onRefresh();
    } catch {
      setResult({ ok: false, text: "Ajana ulaşılamadı. Ajan açık mı ve yerel ağ izni verildi mi?" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" onClick={() => { setResult(null); setOpen(true); }} title="Yazıcı durumu ve kurulum" className={`press inline-flex min-h-12 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-cream outline-none hover:bg-white/10 ${focus}`}>
        <Printer aria-hidden className="size-4" /><span className="sr-only sm:not-sr-only">{bad ? "Yazıcıyı kur" : "Yazıcı"}</span>
      </button>
      {open && (
        <Dialog label="Yazıcı" title="Yazıcı ve fiş" onClose={() => setOpen(false)} footer={<Button type="button" variant="secondary" onClick={() => { onRefresh(); }} className="min-h-12"><RefreshCw aria-hidden className="size-4" />Durumu yenile</Button>}>
          <div className="space-y-4 text-sm">
            <div className={`rounded-xl px-3 py-2 ${bad ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok"}`} role="status">
              {!agent ? "Bu kasa bir bilgisayar ajanına bağlı değil." : !reachable ? "Ajana ulaşılamıyor (kapalı ya da yerel ağ izni yok)." : printers.length === 0 ? "Ajan açık ama yazıcı tanımlı değil." : `Ajan açık · ${printers.length} yazıcı · ${status?.failed.length ? `${status.failed.length} fiş bekliyor` : "hazır"}`}
            </div>
            <ol className="space-y-3">
              {[
                ["Ajanı bu bilgisayara kur", "İndir: /indir/cabukpos-agent.cjs. Windows'ta çift tıkla; tepside menemen. ajanı görünür."],
                ["Ajanı kasaya bağla", "Yönetim → Donanım → Ajan ekle → çıkan kodu ajan ekranına gir. Bu kasa sayfasını bir kez yenile."],
                ["Yazıcıyı ekle ve test et", "Yönetim → Donanım → + Yazıcı ekle (adres ör. 192.168.1.50:9100). Sonra aşağıdaki test fişini yazdır."],
              ].map(([title, desc], i) => (
                <li key={title} className="flex gap-3">
                  <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-ink-2">{i + 1}</span>
                  <span><span className="block font-medium text-ink">{title}</span><span className="block text-muted">{desc}</span></span>
                </li>
              ))}
            </ol>
            <div className="border-t border-line pt-3">
              <Button type="button" onClick={() => void test()} disabled={busy} className="min-h-12 w-full">{busy ? "Gönderiliyor…" : "Test fişi yazdır"}</Button>
              {result && <p className={`mt-2 break-words ${result.ok ? "text-ok" : "text-bad"}`} role="status" aria-live="polite">{result.text}</p>}
              <p className="mt-2 text-xs text-muted">Fiş çıkmıyorsa: yazıcı açık mı, kablosu/ağı doğru mu, ajanda yazıcı adresi doğru mu? Chrome adres çubuğundaki kilit → Site ayarları → Yerel ağ erişimi: İzin ver.</p>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
