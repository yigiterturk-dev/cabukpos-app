"use client";
import { kasaToast } from "./KasaToast";
// Garson sipariş ekranı: ürüne dokun → − adet + → altta sabit "Mutfağa gönder" → masalara dön.
// Kasadaki TabScreen'den farkı: seçimler gönderilene dek cihazda taslaktır; indirim/ikram/ödeme burada yok.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronUp, Minus, MoreHorizontal, Plus, Search, X } from "lucide-react";
import { HorizontalScrollRegion } from "@/components/HorizontalScrollRegion";
import { addDraft, draftCount, draftEvents, draftTotal, stepDraft, DRAFT_MAX_QTY, type DraftLine } from "@/lib/core/draft";
import { optionsText, type OptionGroup } from "@/lib/core/options";
import { qtyText } from "@/lib/core/receipt";
import { normalizeSearchText } from "@/lib/core/search";
import { lineGross, openTabsByTable, type TabLine, type TabState } from "@/lib/core/tab";
import { categoryTone } from "@/lib/ui/categoryTone";
import type { NewTabEvent } from "@/lib/offline/tabs";
import type { KasaProduct, Meta, Table } from "@/lib/offline/state";
import { loadDraft, saveDraft } from "./garson-draft";
import { kasaFmt } from "./kasa-format";
import { useKasaMainProps } from "./KasaPreviewContext";
import { ApprovalDialog, btn, chip, DialogFeedbackContext, MergeDialog, mergeEvents, Modal, MoveDialog, NoteDialog, OptionsDialog, primary, type Waiter } from "./TabScreen";

type Open = { k: "options"; product: KasaProduct } | { k: "bill" } | { k: "more" } | { k: "move" } | { k: "merge" } | { k: "leave" } | { k: "note"; line: DraftLine } | { k: "void"; line: TabLine };

const stepBtn = "press grid size-12 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink outline-none hover:bg-surface-2 focus-visible:ring-4 focus-visible:ring-brand-ring/60 disabled:opacity-40";
const KITCHEN = { yeni: "mutfakta", hazirlaniyor: "hazırlanıyor", hazir: "hazır", teslim: "teslim" } as const;

function Stepper({ name, qty, busy, onStep }: { name: string; qty: number; busy: boolean; onStep: (delta: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-1">
      <button type="button" aria-label={`Azalt: ${name}`} disabled={busy} onClick={() => onStep(-1)} className={stepBtn}><Minus aria-hidden className="size-5" /></button>
      <span className="tabular min-w-7 text-center text-lg font-semibold" aria-live="polite">{qty}</span>
      <button type="button" aria-label={`Artır: ${name}`} disabled={busy || qty >= DRAFT_MAX_QTY} onClick={() => onStep(1)} className={stepBtn}><Plus aria-hidden className="size-5" /></button>
    </div>
  );
}

export function GarsonScreen({ meta, onMeta, table, tabs, allTabs, waiter, add, onBack }: {
  meta: Meta; onMeta: (m: Meta) => void; table: Table; tabs: TabState[]; allTabs: Map<string, TabState>; waiter: Waiter;
  add: (list: NewTabEvent[]) => Promise<unknown>; onBack: () => void;
}) {
  const mainProps = useKasaMainProps();
  const { TL } = kasaFmt(meta);
  const [newTabId] = useState(() => crypto.randomUUID());
  const [pick, setPick] = useState<string | null>(null);
  const tab = tabs.find((t) => t.id === pick) ?? tabs[0] ?? null;
  const tabId = tab?.id ?? newTabId;
  const [draft, setDraftState] = useState<DraftLine[]>(() => loadDraft(table.id));
  const setDraft = (next: DraftLine[]) => { setDraftState(next); saveDraft(table.id, next); };
  const [cat, setCat] = useState<string | null>(null);
  const [query, setQuery] = useState<string | null>(null); // null = arama kapalı
  const [dialog, setDialog] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { window.scrollTo(0, 0); }, []); // masa listesi kaydırılmışken açılınca üstten başlasın
  const open = (next: Open | null) => { setError(null); setDialog(next); };

  const { categories, products: all } = meta.catalog;
  const groups = meta.catalog.optionGroups ?? [];
  const tables = meta.catalog.tables ?? [];
  const needle = normalizeSearchText((query ?? "").trim());
  const catOrder = (p: KasaProduct) => { const i = categories.findIndex((c) => c.id === p.categoryId); return i < 0 ? categories.length : i; };
  const products = all.filter((p) => p.kind === "adet" && (needle ? normalizeSearchText(p.name).includes(needle) : cat === null || p.categoryId === cat))
    .sort((a, b) => catOrder(a) - catOrder(b)); // "Tümü" ve arama: kategori sırasıyla
  const live = tab?.lines.filter((l) => !l.voided) ?? [];
  const waiting = live.filter((l) => !l.sent && l.productId !== null); // kasadan girilip gönderilmemiş
  const ready = tab?.tickets.filter((k) => k.status === "hazir") ?? [];
  const count = draftCount(draft) + waiting.reduce((a, l) => a + l.qtyMilli / 1000, 0);
  const sendTotal = draftTotal(draft) + waiting.reduce((a, l) => a + lineGross(l), 0);

  const ev = (e: NewTabEvent["ev"], approvedBy: string | null = null, approvalToken?: string): NewTabEvent => ({ tabId, tableId: table.id, staffId: waiter.id, approvedBy, approvalToken, ev: e });
  const run = async (list: NewTabEvent[]) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try { await add(list); setDialog(null); return true; }
    catch (e) { setError(e instanceof Error ? e.message : "İşlem tamamlanamadı. Tekrar deneyin."); return false; }
    finally { busyRef.current = false; setBusy(false); }
  };
  const send = async () => {
    const list = draftEvents(draft, waiting, Boolean(tab), () => crypto.randomUUID());
    if (!list.length || !(await run(list.map((e) => ev(e))))) return;
    setDraft([]);
    if (list.some((e) => e.type === "send")) kasaToast(`${table.name} · mutfağa gönderildi`);
    onBack();
  };
  const put = (p: KasaProduct, unitPrice: number, options: DraftLine["options"], note: string | null, qty: number) => {
    setDraft(addDraft(draft, { lineId: crypto.randomUUID(), productId: p.id, name: p.name, unitPrice, vatRate: p.vatRate, options, note, stationId: p.stationId ?? null, qty }));
    setDialog(null);
  };
  const groupsOf = (p: KasaProduct) => (p.optionGroupIds ?? []).map((id) => groups.find((g) => g.id === id)).filter((g): g is OptionGroup => Boolean(g));
  const tap = (p: KasaProduct) => (groupsOf(p).length ? open({ k: "options", product: p }) : put(p, p.price, [], null, 1));
  const step = (p: KasaProduct, delta: number) => {
    if (delta > 0) return tap(p);
    const last = draft.findLast((l) => l.productId === p.id);
    if (last) setDraft(stepDraft(draft, last.lineId, -1));
  };
  const leave = () => (draft.length ? open({ k: "leave" }) : onBack());
  const close = () => open(null);
  const sendLabel = busy ? "Gönderiliyor…" : "Mutfağa gönder";

  return (
    <DialogFeedbackContext.Provider value={{ error: dialog ? error : null, busy }}>
      <div {...mainProps} className="flex min-w-0 flex-1 flex-col outline-none">
        <div className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2">
          <button type="button" disabled={busy} onClick={leave} aria-label="Masalara dön" className={stepBtn}><ArrowLeft aria-hidden className="size-5" /></button>
          <div className="min-w-0 flex-1">
            <h1 id="tab-heading" tabIndex={-1} className="truncate font-display text-xl font-semibold tracking-tight outline-none">{table.name}</h1>
            <p className="tabular truncate text-sm text-muted">{tab ? `Hesap ${TL(tab.remaining)}` : "Boş masa"}</p>
          </div>
          {tab && <button type="button" disabled={busy || tab.billRequested} onClick={() => void run([ev({ type: "bill" })])} className={btn}>{tab.billRequested ? "Hesap istendi" : "Hesap iste"}</button>}
          {tab && <button type="button" disabled={busy} onClick={() => open({ k: "more" })} aria-label="Diğer işlemler" className={stepBtn}><MoreHorizontal aria-hidden className="size-5" /></button>}
        </div>

        {tabs.length > 1 && (
          <div className="flex flex-wrap gap-2 px-3 pt-3" role="group" aria-label="Masadaki adisyonlar">
            {tabs.map((t, i) => <button key={t.id} type="button" disabled={busy} aria-pressed={t.id === tabId} onClick={() => setPick(t.id)} className={chip(t.id === tabId)}>{i + 1}. adisyon · {TL(t.remaining)}</button>)}
          </div>
        )}
        {ready.length > 0 && (
          <div className="mx-3 mt-3 flex items-center gap-3 rounded-xl bg-ok-soft p-3" role="status">
            <p className="min-w-0 flex-1 break-words text-sm font-medium text-ok">Hazır: {live.filter((l) => ready.some((k) => k.lineIds.includes(l.lineId))).map((l) => `${qtyText(l.qtyMilli)}× ${l.name}`).join(", ")}</p>
            <button type="button" disabled={busy} onClick={() => void run(ready.map((k) => ev({ type: "kitchen", ticketId: k.id, status: "teslim" })))} className="press min-h-12 shrink-0 rounded-xl bg-ok-action px-4 text-sm font-semibold text-white outline-none hover:bg-ok-action-hover focus-visible:ring-4 focus-visible:ring-ok/30 disabled:opacity-40">Götürdüm</button>
          </div>
        )}

        <div className="sticky top-0 z-20 border-b border-line bg-canvas px-3 py-2">
          {query === null ? (
            <HorizontalScrollRegion label="Ürün kategorileri, yatay kaydırılabilir" className="flex gap-2">
              <button type="button" aria-label="Ürün ara" onClick={() => setQuery("")} className={`${stepBtn} rounded-full`}><Search aria-hidden className="size-5" /></button>
              <button type="button" aria-pressed={cat === null} onClick={() => setCat(null)} className={chip(cat === null)}>Tümü</button>
              {categories.map((c) => <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)} className={chip(cat === c.id)}>{c.name}</button>)}
            </HorizontalScrollRegion>
          ) : (
            <div className="flex gap-2">
              <input autoFocus type="search" aria-label="Ürün ara" value={query} maxLength={80} onChange={(e) => setQuery(e.target.value)} placeholder="Ürün adı" autoComplete="off" className="min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-base outline-none focus:border-brand focus:ring-4 focus:ring-brand-ring/50" />
              <button type="button" aria-label="Aramayı kapat" onClick={() => setQuery(null)} className={stepBtn}><X aria-hidden className="size-5" /></button>
            </div>
          )}
        </div>

        <div className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(10.25rem,1fr))] content-start gap-3 p-3">
          {products.map((p) => {
            const qty = draftCount(draft.filter((l) => l.productId === p.id));
            return (
              <div key={p.id} className={`relative flex min-h-32 flex-col overflow-hidden rounded-2xl border-2 bg-surface ${qty ? "border-brand" : "border-line"}`}>
                <span aria-hidden className={`absolute inset-x-0 top-0 h-1.5 ${categoryTone(p.categoryId).stripe}`} />
                <button type="button" disabled={busy} onClick={() => tap(p)} className="press flex flex-1 flex-col p-3 pt-4 text-left outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-ring/60">
                  <span className="line-clamp-2 break-words font-display text-base font-semibold leading-snug">{p.name}</span>
                  {/* Adet düğmeleri fiyatın yerine gelir: kart boyu değişmez, komşu ürüne yanlış basılmaz. */}
                  {qty === 0 && <span className="tabular mt-auto pt-2 text-sm font-medium text-ink-2">{TL(p.price)}</span>}
                </button>
                {qty > 0 && <div className="px-1.5 pb-1.5"><Stepper name={p.name} qty={qty} busy={busy} onStep={(d) => step(p, d)} /></div>}
              </div>
            );
          })}
          {products.length === 0 && <p className="col-span-full rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{needle ? "Bu adla ürün yok." : "Bu kategoride ürün yok."}</p>}
        </div>

        <div className="sticky bottom-0 z-20 border-t border-line bg-surface p-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          {error && !dialog && <p className="mb-2 break-words rounded-xl bg-bad-soft px-3 py-2 text-sm font-medium text-bad" role="alert">{error}</p>}
          <div className="flex items-stretch gap-2">
            <button type="button" disabled={busy || (!tab && !count)} onClick={() => open({ k: "bill" })} aria-label="Adisyonu göster" className="press flex min-h-14 min-w-28 shrink-0 items-center justify-between gap-2 rounded-xl border border-line px-3 text-left outline-none hover:bg-surface-2 focus-visible:ring-4 focus-visible:ring-brand-ring/60 disabled:opacity-40">
              <span><span className="block text-xs text-muted">{count ? `${qtyText(count * 1000)} yeni` : "Adisyon"}</span><span data-testid="send-total" className="tabular block font-semibold">{TL(count ? sendTotal : tab?.remaining ?? 0)}</span></span>
              <ChevronUp aria-hidden className="size-4 text-muted" />
            </button>
            <button type="button" disabled={!count || busy} onClick={() => void send()} className={`min-h-14 min-w-0 flex-1 text-lg ${primary}`}>{sendLabel}</button>
          </div>
        </div>

        {dialog?.k === "options" && <OptionsDialog product={dialog.product} currency={meta.device?.currency} busy={busy} groups={groupsOf(dialog.product)} onClose={close} onAdd={(unit, opts, note, q) => put(dialog.product, unit, opts, note, q / 1000)} />}
        {dialog?.k === "note" && <NoteDialog line={dialog.line} busy={busy} onClose={() => open({ k: "bill" })} onSave={(note) => {
          const rest = draft.filter((l) => l.lineId !== dialog.line.lineId);
          setDraft(addDraft(rest, { ...dialog.line, note }));
          open({ k: "bill" });
        }} />}
        {dialog?.k === "bill" && (
          <Modal label={`${table.name} adisyonu`} onClose={close} closeDisabled={busy}>
            {draft.length > 0 && <>
              <h2 className="mb-1 text-sm font-semibold">Gönderilecek</h2>
              <ul className="mb-4 divide-y divide-line">
                {draft.map((l) => (
                  <li key={l.lineId} className="flex items-center gap-2 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-medium">{l.name}</span>
                      {l.options.length > 0 && <span className="block break-words text-xs text-muted">{optionsText(l.options)}</span>}
                      <button type="button" disabled={busy} onClick={() => open({ k: "note", line: l })} aria-label={`Not: ${l.name}`} className="min-h-11 break-words text-left text-sm text-brand underline-offset-2 outline-none hover:underline focus-visible:ring-4 focus-visible:ring-brand-ring/60">{l.note ?? "Not ekle"}</button>
                    </span>
                    <Stepper name={l.name} qty={l.qty} busy={busy} onStep={(d) => setDraft(stepDraft(draft, l.lineId, d))} />
                  </li>
                ))}
              </ul>
            </>}
            {live.length > 0 && <>
              <h2 className="mb-1 text-sm font-semibold">Masada</h2>
              <ul className="mb-4 divide-y divide-line">
                {live.map((l) => {
                  const k = tab?.tickets.find((t) => t.lineIds.includes(l.lineId));
                  return (
                    <li key={l.lineId} className="flex items-center gap-2 py-2">
                      <span className="tabular w-8 shrink-0 font-semibold">{qtyText(l.qtyMilli)}×</span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words">{l.name}</span>
                        <span className="block break-words text-xs text-muted">{[optionsText(l.options), l.note, l.comped && "ikram", k ? KITCHEN[k.status] : !l.sent && l.productId ? "gönderilmedi" : null].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="tabular shrink-0 text-sm">{TL(l.comped ? 0 : lineGross(l))}</span>
                      {l.paidMilli === 0 && <button type="button" disabled={busy} aria-label={`İptal: ${l.name}`} onClick={() => (l.sent ? open({ k: "void", line: l }) : void run([ev({ type: "void", lineId: l.lineId, reason: "gönderilmeden silindi" })]))} className={stepBtn}><X aria-hidden className="size-4" /></button>}
                    </li>
                  );
                })}
              </ul>
            </>}
            {!draft.length && !live.length && <p className="mb-4 text-sm text-muted">Adisyon boş.</p>}
            <button type="button" disabled={busy} onClick={close} className={`w-full ${btn}`}>Kapat</button>
          </Modal>
        )}
        {dialog?.k === "void" && (
          <ApprovalDialog permission="void" meta={meta} onMeta={onMeta} waiter={waiter} title={`İptal: ${dialog.line.name}`} busy={busy} onClose={close}
            onOk={async (by, reason, _d, token) => { await run([ev({ type: "void", lineId: dialog.line.lineId, reason }, by, token)]); }} />
        )}
        {dialog?.k === "more" && (
          <Modal label={table.name} onClose={close}>
            <div className="grid gap-2">
              <button type="button" onClick={() => open({ k: "move" })} className={btn}>Masayı taşı</button>
              <button type="button" onClick={() => open({ k: "merge" })} className={btn}>Masa birleştir</button>
            </div>
          </Modal>
        )}
        {dialog?.k === "move" && <MoveDialog table={table} tables={tables} occupied={openTabsByTable(allTabs)} busy={busy} onClose={close} onPick={(id) => void run([ev({ type: "move", toTableId: id })]).then((ok) => {
          if (!ok) return;
          saveDraft(id, draft); // gönderilmemiş seçimler masayla birlikte taşınır
          setDraft([]);
          onBack();
        })} />}
        {dialog?.k === "merge" && <MergeDialog tables={tables} allTabs={allTabs} tabId={tabId} TL={TL} busy={busy} onClose={close} onPick={(src) => void run(mergeEvents(src, tabId, waiter.id, ev))} />}
        {dialog?.k === "leave" && (
          <Modal label="Sipariş gönderilmedi" onClose={close} closeDisabled={busy}>
            <p className="mb-4 text-sm text-muted">Seçtiğiniz ürünler henüz mutfağa gitmedi.</p>
            <div className="grid gap-2">
              <button type="button" disabled={busy} onClick={() => void send()} className={primary}>{sendLabel}</button>
              <button type="button" disabled={busy} onClick={close} className={btn}>Siparişe dön</button>
              <button type="button" disabled={busy} onClick={() => { setDraft([]); onBack(); }} className={`${btn} text-bad`}>Seçimleri sil ve çık</button>
            </div>
          </Modal>
        )}
      </div>
    </DialogFeedbackContext.Provider>
  );
}
