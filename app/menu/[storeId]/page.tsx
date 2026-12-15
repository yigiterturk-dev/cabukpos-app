/* eslint-disable @next/next/no-img-element */
// QR menü + self-order kiosko (herkese açık). k sırrı URL'de yoksa yalnız menü görünür.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { kioskConn, menuByStore, type MenuData } from "@/lib/kiosk";
import { menuByBrand } from "@/lib/brands";
import { clientIp, hit } from "@/lib/ratelimit";
import { formatReceipt, isCurrency } from "@/lib/core/money";
import { Cart, Add, WaiterCall } from "./Cart";
import { Empty } from "@/components/ui";
import { SkipToContent } from "@/components/SkipToContent";
import { RateLimitNotice } from "@/components/RateLimitNotice";
import { UtensilsCrossed } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ marka?: string }> }): Promise<Metadata> {
  const { storeId } = await params;
  const { marka } = await searchParams;
  const m: (MenuData & { brand?: string }) | null = marka ? await menuByBrand(storeId, marka) : await menuByStore(storeId);
  const title = m ? `${m.brand ? m.brand + " · " : ""}${m.store} · Menü` : "Menü";
  return { title, robots: { index: false, follow: false } };
}

export default async function Menu({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ k?: string; marka?: string }> }) {
  const { storeId } = await params;
  const { k, marka } = await searchParams;
  if ((await hit(`menu:${await clientIp()}`, 1)) > 60) {
    return <RateLimitNotice resource="Menü" />;
  }
  const menu: (MenuData & { brand?: string }) | null = marka ? await menuByBrand(storeId, marka) : await menuByStore(storeId);
  if (!menu) notFound();
  const [tenant] = await getDb().select({ currency: schema.tenants.currency }).from(schema.stores).innerJoin(schema.tenants, eq(schema.tenants.id, schema.stores.tenantId)).where(eq(schema.stores.id, storeId));
  const currency = isCurrency(tenant?.currency) ? tenant.currency : "TRY";
  const conn = k ? Boolean(await kioskConn(storeId, k)) : false;
  const ordering = conn || Boolean(menu.whatsapp);
  const cats = menu.categories.filter((c) => menu.products.some((p) => p.categoryId === c.id));
  const uncategorized = menu.products.filter((p) => !p.categoryId);
  const groups = [...cats.map((c) => ({ id: c.id, name: c.name, items: menu.products.filter((p) => p.categoryId === c.id) })), ...(uncategorized.length ? [{ id: "diger", name: "Diğer", items: uncategorized }] : [])];
  const title = menu.brand ?? menu.tenant;
  const sub = menu.brand ? `${menu.tenant} · ${menu.store}` : menu.store;
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-7" style={{ paddingBottom: "var(--kiosk-cart-space, 6rem)" }}>
      <SkipToContent />
      <header className="mb-5">
        <h1 id="main-content" tabIndex={-1} className="break-words rounded-sm font-display text-3xl font-semibold leading-tight text-ink outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60" title={`${title} · ${sub}`}>{title}</h1>
        <p className="mt-1 break-words text-sm font-medium text-brand">{sub}</p>
        <p className="mt-1.5 break-words text-sm text-muted">{conn ? "Seç, sepeti onayla — siparişin mutfağa düşsün." : menu.whatsapp ? "Seç, WhatsApp'tan gönder — kasa onaylar." : "Sipariş için kasa ya da garson yardımcı olur."}</p>
        {ordering && <a href="#kiosk-cart" className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-brand outline-none hover:bg-brand-soft focus-visible:ring-4 focus-visible:ring-brand-ring/60">Sepete git</a>}
      </header>
      {groups.length > 1 && (
        <nav aria-label="Kategoriler" className="sticky top-0 z-10 -mx-4 mb-4 border-b border-line bg-bg/90 px-4 py-2 backdrop-blur">
          <ul className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {groups.map((g, i) => (
              <li key={g.id} className="shrink-0">
                <a href={`#kategori-${i}`} className="inline-flex min-h-9 items-center rounded-full border border-line bg-surface px-3.5 text-sm font-medium text-ink-2 outline-none hover:border-line-strong hover:bg-surface-2 focus-visible:ring-4 focus-visible:ring-brand-ring/60">{g.name}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {groups.map((g, i) => (
        <section key={g.id} id={`kategori-${i}`} className="mb-8 scroll-mt-16">
          <h2 className="mb-2.5 border-b border-line pb-1.5 text-base font-semibold text-ink">{g.name}</h2>
          <ul className="space-y-2.5">
            {g.items.map((p) => (
              <li key={p.id} className={`flex gap-3 rounded-2xl border border-line bg-surface ${p.imageAt ? "p-2.5" : "px-3.5 py-2.5"}`}>
                {p.imageAt && (
                  <img src={`/menu/${storeId}/foto/${p.id}?v=${p.imageAt}`} alt={p.name} loading="lazy" decoding="async" width={96} height={96} className="size-24 shrink-0 rounded-xl border border-line object-cover" />
                )}
                <div className="flex min-w-0 flex-1 flex-col py-0.5">
                  <div className="min-w-0">
                    <p className="break-words text-[15px] font-semibold leading-snug text-ink" title={p.name}>{p.name}</p>
                    {p.description && <p className="mt-0.5 break-words text-sm leading-snug text-muted [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">{p.description}</p>}
                  </div>
                  <div className="mt-auto flex items-end justify-between gap-2 pt-1.5">
                    <span className="tabular text-[15px] font-semibold text-ink">{formatReceipt(p.price, currency)}{p.kind === "tartili" ? "/kg" : ""}</span>
                    {conn && p.kind === "tartili" && <span className="shrink-0 text-xs text-muted">Kasada tartılır</span>}
                    {ordering && p.kind === "adet" && <Add id={p.id} name={p.name} price={p.price} />}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {menu.products.length === 0 && <Empty icon={<UtensilsCrossed aria-hidden />}>Menü henüz boş. Ürünler yönetim paneline eklendiğinde burada görünür.</Empty>}
      {ordering && <Cart storeId={storeId} secret={k ?? ""} vertical={menu.vertical} currency={currency} whatsapp={menu.whatsapp} mode={conn ? "kiosk" : "whatsapp"} />}
      {conn && menu.vertical === "restoran" && menu.tables.length > 0 && <WaiterCall storeId={storeId} secret={k!} tables={menu.tables} />}
      {menu.googleReviewUrl && (
        <div className="mt-8 flex justify-center">
          <a href={menu.googleReviewUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full border border-line bg-surface px-5 text-sm font-semibold text-brand outline-none hover:bg-brand-soft focus-visible:ring-4 focus-visible:ring-brand-ring/60">Bizi değerlendir</a>
        </div>
      )}
      {!conn && <p className="mt-10 text-center text-xs text-muted">menemen. ile hazırlanmıştır.</p>}
    </main>
  );
}
