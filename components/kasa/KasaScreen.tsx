"use client";
// Kasa (masa) ekranı: kasiyer masaya dokununca hesabı görür, tek büyük düğmeyle kapatır.
// Ürün ekleme/taşıma/birleştirme/indirim gibi işler "Düzenle" ile açılan tam adisyon ekranında.
import { useState } from "react";
import { ArrowLeft, Check, Pencil } from "lucide-react";
import { qtyText } from "@/lib/core/receipt";
import { lineGross, type TabLine, type TabState } from "@/lib/core/tab";
import type { Meta, Table } from "@/lib/offline/state";
import type { NewTabEvent } from "@/lib/offline/tabs";
import { kasaFmt } from "./kasa-format";
import { useKasaMainProps } from "./KasaPreviewContext";
import { minutesSince } from "./useTabs";

const focus = "outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60";
const STATUS = { yeni: "mutfakta", hazirlaniyor: "hazırlanıyor", hazir: "hazır", teslim: "teslim" } as const;

export function KasaScreen({ meta, table, tabs, waiter, canPay, add, now, onBill, onAdvanced, onBack }: {
  meta: Meta;
  table: Table;
  tabs: TabState[];
  waiter: { id: string; name: string; role: string };
  canPay: boolean;
  add: (list: NewTabEvent[]) => Promise<unknown>;
  now: number;
  onBill: (tabId: string) => void;
  onAdvanced: () => void;
  onBack: () => void;
}) {
  const mainProps = useKasaMainProps();
  const { TL } = kasaFmt(meta);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tab = tabs.find((t) => t.id === pick) ?? tabs[0] ?? null;
  const live = tab?.lines.filter((l) => !l.voided) ?? [];
  const unsent = live.filter((l) => !l.sent);
  const ready = tab?.tickets.filter((k) => k.status === "hazir") ?? [];
  const settled = Boolean(tab && tab.remaining === 0 && live.length > 0 && live.every((l) => l.comped || l.paidMilli >= l.qtyMilli));

  const run = async (list: NewTabEvent["ev"][], then?: () => void): Promise<void> => {
    if (!tab) return;
    setBusy(true);
    setError(null);
    try {
      await add(list.map((ev) => ({ tabId: tab.id, tableId: table.id, staffId: waiter.id, ev })));
      then?.();
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setError(/yetki|izin|onay/i.test(message) ? message : "İşlem kaydedilemedi. Tekrar dene; sorun sürerse Takıldım'dan yardım al.");
    } finally {
      setBusy(false);
    }
  };

  const statusOf = (l: TabLine) => tab?.tickets.find((t) => t.lineIds.includes(l.lineId))?.status;

  return (
    <div {...mainProps} className={`mx-auto w-full max-w-2xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] ${focus}`}>
      <div className="flex items-center gap-2 border-b border-line py-2">
        <button type="button" disabled={busy} onClick={onBack} className={`press -ml-2 inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-sm font-medium text-ink-2 hover:bg-surface-3 disabled:opacity-50 ${focus}`}>
          <ArrowLeft aria-hidden className="size-4" />Salon
        </button>
        <h2 className="min-w-0 flex-1 truncate font-display text-xl font-semibold tracking-tight" title={table.name}>{table.name}</h2>
        {tab && <span className="shrink-0 text-sm text-muted">{minutesSince(tab.openedAt, now)} dk</span>}
      </div>

      {tabs.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line py-2.5" role="group" aria-label="Adisyon seçimi">
          {tabs.map((t, i) => (
            <button key={t.id} type="button" aria-pressed={t.id === tab?.id} onClick={() => setPick(t.id)} className={`press inline-flex min-h-11 items-center rounded-[10px] border px-3 text-sm ${t.id === tab?.id ? "border-brand bg-brand-soft font-medium text-brand" : "border-line bg-surface text-ink-2 hover:border-line-strong"} ${focus}`}>
              Adisyon {i + 1}
            </button>
          ))}
        </div>
      )}

      {!tab || live.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-base font-medium text-ink">Bu masada açık hesap yok</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Sipariş eklemek için ürün seçin; masa kendiliğinden açılır.</p>
          <button type="button" disabled={busy} onClick={onAdvanced} className={`press mt-5 inline-flex min-h-14 items-center justify-center rounded-xl bg-brand-action px-5 font-semibold text-white shadow-rest hover:bg-brand-action-hover disabled:opacity-40 ${focus}`}>Sipariş ekle</button>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-line" aria-label="Hesap kalemleri">
            {live.map((l) => {
              const status = statusOf(l);
              return (
                <li key={l.lineId} className="flex items-start gap-3 py-3">
                  <span className="tabular w-7 shrink-0 pt-0.5 text-sm font-semibold text-ink-2">{qtyText(l.qtyMilli)}×</span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[15px] font-medium text-ink">{l.name}</span>
                    {l.options.length > 0 && <span className="block break-words text-sm text-muted">{l.options.map((o) => o.name).join(", ")}</span>}
                    {l.note && <span className="block break-words text-sm text-warn">Not: {l.note}</span>}
                    <span className="mt-1 flex flex-wrap gap-1 text-xs">
                      {!l.sent && l.productId !== null && <span className="rounded bg-warn-soft px-1.5 py-0.5 text-warn">gönderilmedi</span>}
                      {status && <span className={`rounded px-1.5 py-0.5 ${status === "hazir" ? "bg-ok-action text-white" : "bg-surface-3 text-ink-2"}`}>{STATUS[status]}</span>}
                      {l.comped && <span className="rounded bg-brand-soft px-1.5 py-0.5 text-brand">ikram</span>}
                      {l.paidMilli > 0 && <span className="rounded bg-surface-3 px-1.5 py-0.5 text-ink-2">ödendi {qtyText(l.paidMilli)}</span>}
                    </span>
                  </span>
                  <span className="tabular shrink-0 pt-0.5 text-[15px] font-medium text-ink">{TL(l.comped ? 0 : lineGross(l))}</span>
                </li>
              );
            })}
          </ul>

          {unsent.length > 0 && <p className="mt-3 rounded-xl border border-warn/30 bg-warn-soft px-3 py-2 text-sm text-warn">Gönderilmemiş kalem var. Mutfağa göndermek için Düzenle.</p>}
          {tab.billRequested && <p className="mt-3 text-sm text-brand">Garson hesabı istedi.</p>}

          <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm">
            {tab.discountAmount > 0 && <div className="flex justify-between text-ink-2"><span>İndirim</span><span className="tabular">−{TL(tab.discountAmount)}</span></div>}
            {tab.paid > 0 && <div className="flex justify-between text-ink-2"><span>Ödenen</span><span className="tabular">−{TL(tab.paid)}</span></div>}
            <div className="flex items-baseline justify-between pt-1">
              <span className="text-sm font-medium text-ink-2">Kalan</span>
              <span className="tabular font-display text-4xl font-semibold tracking-tight text-ink" data-testid="tab-remaining">{TL(tab.remaining)}</span>
            </div>
          </div>

          {error && <p role="alert" aria-live="assertive" className="mt-3 rounded-xl border border-bad/30 bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}

          <div className="sticky bottom-0 z-10 mt-4 space-y-2 bg-canvas/95 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur">
            {ready.length > 0 && (
              <button type="button" disabled={busy} onClick={(event) => { const button = event.currentTarget; void run(ready.map((k) => ({ type: "kitchen" as const, ticketId: k.id, status: "teslim" as const }))).then(() => { button.blur(); }); }} className={`press flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ok-action text-sm font-medium text-white shadow-card hover:bg-ok-action-hover disabled:opacity-40 ${focus}`}>
                <Check aria-hidden className="size-4" />Hazır — teslim edildi
              </button>
            )}
            {canPay && (settled ? (
              <button type="button" disabled={busy} onClick={() => void run([{ type: "close", reason: "ödenecek tutar yok" }], onBack)} className={`press flex min-h-16 w-full items-center justify-center rounded-2xl bg-brand-action text-lg font-semibold text-white shadow-rest hover:bg-brand-action-hover disabled:opacity-40 ${focus}`}>{busy ? "Kapatılıyor…" : "Masayı kapat"}</button>
            ) : (
              <button type="button" disabled={busy || tab.remaining <= 0} onClick={() => onBill(tab.id)} className={`press flex min-h-16 w-full items-center justify-center rounded-2xl bg-brand-action text-xl font-semibold text-white shadow-rest hover:bg-brand-action-hover disabled:opacity-40 ${focus}`}>Hesabı kapat</button>
            ))}
            <button type="button" disabled={busy} onClick={onAdvanced} className={`press flex min-h-12 w-full items-center justify-center gap-2 rounded-[10px] border border-line bg-surface text-sm font-medium text-ink-2 hover:border-line-strong hover:bg-surface-2 disabled:opacity-40 ${focus}`}>
              <Pencil aria-hidden className="size-4" />Düzenle
            </button>
          </div>
        </>
      )}
    </div>
  );
}
