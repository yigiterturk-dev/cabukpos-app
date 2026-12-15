"use client";
// Kasa alıştırması: sahte masalar/ürünlerle garson ve kasa akışını kayıt olmadan denemek.
// Hiçbir şey sunucuya yazılmaz; sayfa kapanınca unutulur.
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw, ShieldCheck } from "lucide-react";
import { foldTabs, openTabsByTable, type TabEvent, type TabState } from "@/lib/core/tab";
import type { NewTabEvent } from "@/lib/offline/tabs";
import type { KasaProduct, Meta, Table } from "@/lib/offline/state";
import { GarsonScreen } from "@/components/kasa/GarsonScreen";
import { KasaScreen } from "@/components/kasa/KasaScreen";
import { kasaFmt } from "@/components/kasa/kasa-format";

const now0 = Date.now();
const mkTable = (id: string, areaId: string, name: string): Table => ({ id, areaId, name });
const tables: Table[] = [mkTable("pr-m1", "pra", "M1"), mkTable("pr-m2", "pra", "M2"), mkTable("pr-m3", "pra", "M3"), mkTable("pr-m4", "pra", "M4")];
const products = [
  { id: "pr-p1", name: "Sucuklu Menemen", price: 15000, categoryId: "pr-c1" },
  { id: "pr-p2", name: "Kaşarlı Menemen", price: 14500, categoryId: "pr-c1" },
  { id: "pr-p3", name: "Pastırmalı Menemen", price: 18000, categoryId: "pr-c1" },
  { id: "pr-p4", name: "Sahanda Yumurta", price: 8000, categoryId: "pr-c2" },
  { id: "pr-p5", name: "Çay", price: 1500, categoryId: "pr-c3" },
  { id: "pr-p6", name: "Ayran", price: 3000, categoryId: "pr-c3" },
  { id: "pr-p7", name: "Kaşarlı Tost", price: 9500, categoryId: "pr-c4" },
  { id: "pr-p8", name: "Türk Kahvesi", price: 6000, categoryId: "pr-c3" },
].map((p): KasaProduct => ({ ...p, vatRate: 10, barcodes: [], kind: "adet", plu: null, quick: true, stationId: null, optionGroupIds: [] }));

const meta: Meta = {
  key: "state", v: "practice",
  device: { id: "pr-d", name: "Alıştırma kasası", receiptPrefix: "PR", tenantName: "Alıştırma Restoranı", vertical: "restoran", role: "kasa", stations: [], storeName: "Merkez", storeAddress: "", nextReceiptNo: 1, billing: null },
  catalog: {
    categories: [{ id: "pr-c1", name: "Menemenler" }, { id: "pr-c2", name: "Yumurtalar" }, { id: "pr-c3", name: "İçecekler" }, { id: "pr-c4", name: "Kahvaltılık" }],
    products,
    staff: [{ id: "pr-s1", name: "Ayşe Garson", role: "garson", pinHash: "" }, { id: "pr-s2", name: "Mehmet Kasiyer", role: "kasiyer", pinHash: "" }],
    areas: [{ id: "pra", name: "Salon" }],
    tables,
    stations: [],
    optionGroups: [],
    deliveryZones: [],
    priceLists: [],
  },
  shift: { id: "pr-sh", openedBy: "pr-s2", openedAt: new Date(now0 - 3600_000).toISOString(), openingCash: 0 },
  lastClosed: null, nextSeq: 1, pinFails: 0, pinLockUntil: 0, agent: null, lan: null, drops: [],
};

export function PracticeClient() {
  const { TL } = kasaFmt(meta);
  const [events, setEvents] = useState<TabEvent[]>([]);
  const [mode, setMode] = useState<"garson" | "kasa">("garson");
  const [tableId, setTableId] = useState<string | null>(null);
  const [payNote, setPayNote] = useState(false);
  const [now] = useState(now0);
  const add = async (list: NewTabEvent[]) => {
    const base = Date.now();
    setEvents((old) => [...old, ...list.map((e, i) => ({ id: crypto.randomUUID(), tabId: e.tabId, tableId: e.tableId, at: new Date(base + i).toISOString(), staffId: e.staffId, approvedBy: e.approvedBy ?? null, approvalToken: e.approvalToken ?? undefined, seq: null, ev: e.ev }))]);
  };
  const tabs = useMemo(() => foldTabs(events), [events]);
  const byTable = useMemo(() => openTabsByTable(tabs), [tabs]);
  const table = tableId ? tables.find((t) => t.id === tableId) ?? null : null;
  const waiter = mode === "garson" ? { id: "pr-s1", name: "Ayşe Garson", role: "garson" as const } : { id: "pr-s2", name: "Mehmet Kasiyer", role: "kasiyer" as const };

  return (
    <main className="mx-auto min-h-dvh w-full max-w-3xl px-4 py-6">
      <nav className="mb-4 flex flex-wrap items-center gap-3" aria-label="Alıştırma üst şeridi">
        <Link href="/demo" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ink-2 outline-none hover:bg-surface-2 focus-visible:ring-4 focus-visible:ring-brand-ring/60"><ArrowLeft aria-hidden className="size-4" />Demolar</Link>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand"><ShieldCheck aria-hidden className="size-3.5" />Alıştırma · hiçbir şey kaydedilmez</span>
        <div className="ml-auto flex items-center gap-2">
          <div role="group" aria-label="Ekran" className="flex rounded-lg border border-line bg-surface p-1">
            {(["garson", "kasa"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setTableId(null); }} className={`min-h-9 rounded-md px-3 text-sm font-medium ${mode === m ? "bg-brand-soft text-brand" : "text-ink-2 hover:bg-surface-2"}`}>{m === "garson" ? "Garson" : "Kasa"}</button>
            ))}
          </div>
          <button type="button" onClick={() => { setEvents([]); setTableId(null); setPayNote(false); }} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-ink-2 outline-none hover:bg-surface-2 focus-visible:ring-4 focus-visible:ring-brand-ring/60"><RotateCcw aria-hidden className="size-4" />Sıfırla</button>
        </div>
      </nav>

      {!table ? (
        <section aria-label="Alıştırma masaları">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">Masaya dokun</h1>
          <p className="mt-1 text-sm text-muted">{mode === "garson" ? "Ürüne dokun, adet seç, Mutfağa gönder." : "Hesabı gör, Nakit/Kart ile kapat."} Kayıt tutulmaz; istediğin kadar dene.</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {tables.map((t) => {
              const open = byTable.get(t.id) ?? [];
              const remaining = open.reduce((sum, x) => sum + x.remaining, 0);
              return (
                <button key={t.id} type="button" onClick={() => setTableId(t.id)} className={`press min-h-28 rounded-2xl border p-4 text-left outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60 ${open.length ? "border-brand/40 bg-brand-soft/40" : "border-line bg-surface hover:bg-surface-2"}`}>
                  <span className="block font-display text-lg font-semibold text-ink">{t.name}</span>
                  <span className="mt-1 block text-sm text-ink-2">{open.length ? `${open.length} adisyon` : "Boş"}</span>
                  {remaining > 0 && <span className="tabular mt-1 block text-sm font-semibold text-brand">{TL(remaining)}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ) : mode === "garson" ? (
        <div className="rounded-2xl border border-line bg-canvas">
          <GarsonScreen key={table.id} meta={meta} onMeta={() => {}} table={table} tabs={byTable.get(table.id) ?? []} allTabs={tabs} waiter={waiter} add={add} onBack={() => setTableId(null)} />
        </div>
      ) : (
        <div className="rounded-2xl border border-line bg-canvas">
          <KasaScreen key={table.id} meta={meta} table={table} tabs={byTable.get(table.id) ?? []} waiter={waiter} canPay add={add} now={now} onBill={() => setPayNote(true)} onAdvanced={() => setMode("garson")} onBack={() => setTableId(null)} />
        </div>
      )}

      {payNote && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-espresso/60 p-4" role="dialog" aria-modal="true" aria-labelledby="practice-pay">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-pop">
            <h2 id="practice-pay" className="font-display text-xl font-semibold text-ink">Ödeme alıştırmada kapalı</h2>
            <p className="mt-2 text-sm text-ink-2">Gerçek kasada bu düğme Nakit/Kart seçimini açar ve para üstünü hesaplar. Alıştırmada kayıt tutulmadığı için ödeme adımı gösterilmez.</p>
            <button type="button" autoFocus onClick={() => setPayNote(false)} className="press mt-4 min-h-12 w-full rounded-xl bg-brand-action px-4 font-semibold text-white outline-none hover:bg-brand-action-hover focus-visible:ring-4 focus-visible:ring-brand-ring/60">Anladım</button>
          </div>
        </div>
      )}
    </main>
  );
}
