"use client";
// TV menü ekranı: kategorileri belirli aralıkla döndürür, büyük tipografi ve fotoğraflarla. Kontrol yok.
import { useEffect, useMemo, useState } from "react";
import { formatReceipt, type Currency } from "@/lib/core/money";

type Product = { id: string; name: string; description: string | null; price: number; categoryId: string | null; kind: "adet" | "tartili"; imageAt: number | null };

export function TvBoard({ storeId, tenant, store, categories, products, currency, rotateMs = 12_000 }: {
  storeId: string; tenant: string; store: string; currency: Currency;
  categories: { id: string; name: string }[];
  products: Product[];
  rotateMs?: number;
}) {
  const groups = useMemo(() => {
    const cats = categories.filter((c) => products.some((p) => p.categoryId === c.id));
    const uncat = products.filter((p) => !p.categoryId);
    return [...cats.map((c) => ({ id: c.id, name: c.name, items: products.filter((p) => p.categoryId === c.id) })), ...(uncat.length ? [{ id: "diger", name: "Diğer", items: uncat }] : [])];
  }, [categories, products]);
  const [index, setIndex] = useState(0);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    if (groups.length < 2) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % groups.length), rotateMs);
    return () => window.clearInterval(timer);
  }, [groups.length, rotateMs]);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const current = groups[index] ?? groups[0];
  const cols = (current?.items.length ?? 0) <= 3 ? "sm:grid-cols-3" : (current?.items.length ?? 0) <= 6 ? "sm:grid-cols-3 lg:grid-cols-4" : "sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";
  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden bg-espresso text-cream">
      <header className="flex items-baseline justify-between gap-4 border-b border-white/10 px-8 py-5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-cream-muted">{tenant}</p>
          <h1 className="truncate font-display text-4xl font-semibold tracking-tight">{store}</h1>
        </div>
        <div className="flex items-center gap-4">
          <span className="tabular text-2xl font-medium text-cream-muted">{clock.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" })}</span>
          <span className="rounded-full bg-brand-action px-4 py-1.5 text-lg font-semibold text-white">Menü</span>
        </div>
      </header>
      <section className="flex min-h-0 flex-1 flex-col px-8 py-6">
        {current ? (
          <>
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h2 className="font-display text-5xl font-semibold tracking-tight">{current.name}</h2>
              {groups.length > 1 && (
                <div className="flex gap-1.5" aria-hidden>
                  {groups.map((g, i) => <span key={g.id} className={`h-1.5 rounded-full transition-all ${i === index ? "w-8 bg-brand-action" : "w-3 bg-white/25"}`} />)}
                </div>
              )}
            </div>
            <ul className={`grid min-h-0 flex-1 content-start gap-4 overflow-hidden ${cols}`}>
              {current.items.slice(0, 12).map((p) => (
                <li key={p.id} className="flex min-h-0 items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  {p.imageAt && <img src={`/menu/${storeId}/foto/${p.id}?v=${p.imageAt}`} alt="" className="size-28 shrink-0 rounded-xl object-cover" />}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 break-words text-2xl font-semibold leading-tight">{p.name}</p>
                    {p.description && <p className="mt-1 line-clamp-2 break-words text-base text-cream-muted">{p.description}</p>}
                    <p className="tabular mt-2 text-2xl font-semibold text-cream">{formatReceipt(p.price, currency)}{p.kind === "tartili" ? "/kg" : ""}</p>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="grid flex-1 place-items-center text-2xl text-cream-muted">Menü henüz hazır değil.</div>
        )}
      </section>
      <footer className="border-t border-white/10 px-8 py-3 text-right text-sm text-cream-muted">menemen. · menü</footer>
    </main>
  );
}
