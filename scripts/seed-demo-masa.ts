// scripts/seed-demo-masa.ts — demo kiracısında salonu canlı gösterir: açık masalar, mutfakta bekleyen fişler, personel PIN'leri.
// Kullanım: node --import ./tests/ts-resolve.mjs --env-file=.env.local scripts/seed-demo-masa.ts [e-posta]
import { and, eq } from "drizzle-orm";
import { getDb, schema, withTenant, closeDb } from "@/db";
import { applyDoc } from "@/lib/sync/apply";
import { hashPin } from "@/lib/auth/pin";
import type { TabDoc } from "@/lib/sync/docs";

const EMAIL = process.argv[2] ?? "menemen@example.com";
const PINS: Record<string, string> = { "Menemen Yönetici": "4826", "Elif Kaya": "2468", "Mert Aydın": "1357", "Zeynep Arslan": "2580", "Burak Şahin": "3691" };
const db = getDb();
const [u] = await db.select({ tenantId: schema.users.tenantId }).from(schema.users).where(eq(schema.users.email, EMAIL));
if (!u) throw new Error(`kiracı yok: ${EMAIL}`);
const tenantId = u.tenantId;

const { store, device, staff, menu, tables, station } = await withTenant(tenantId, async (tx) => ({
  store: (await tx.select({ id: schema.stores.id }).from(schema.stores).orderBy(schema.stores.createdAt).limit(1))[0]!,
  device: (await tx.select({ id: schema.devices.id, receiptPrefix: schema.devices.receiptPrefix }).from(schema.devices).limit(1))[0]!,
  staff: await tx.select({ id: schema.staff.id, name: schema.staff.name, role: schema.staff.role }).from(schema.staff),
  menu: await tx.select({ id: schema.products.id, name: schema.products.name, price: schema.products.price, vatRate: schema.products.vatRate }).from(schema.products).where(eq(schema.products.sellable, true)),
  tables: await tx.select({ id: schema.tables.id, name: schema.tables.name }).from(schema.tables).where(eq(schema.tables.active, true)).orderBy(schema.tables.name),
  station: (await tx.select({ id: schema.stations.id }).from(schema.stations).limit(1))[0] ?? null,
}));

await withTenant(tenantId, async (tx) => {
  for (const s of staff) if (PINS[s.name]) await tx.update(schema.staff).set({ pinHash: await hashPin(PINS[s.name]!) }).where(and(eq(schema.staff.id, s.id)));
});

const ctx = { tenantId, storeId: store.id, deviceId: device.id, receiptPrefix: device.receiptPrefix };
const by = (n: string) => staff.find((s) => s.name === n)!.id;
const urun = (n: string) => { const m = menu.find((x) => x.name === n); if (!m) throw new Error(`ürün yok: ${n}`); return m; };
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const apply = async (doc: TabDoc) => { const r = await applyDoc(ctx, doc); if (!r.ok) throw new Error(`${doc.ev.type}: ${r.error}`); };

// [masa sırası, garson, misafir, dk önce açıldı, satırlar, mutfak durumu, hesap istendi]
const PLAN: Array<[number, string, number, number, Array<[string, number]>, "yeni" | "hazirlaniyor" | "hazir" | "teslim", boolean]> = [
  [0, "Mert Aydın", 2, 6, [["Sucuklu Menemen", 1], ["Sade Menemen", 1], ["Çay", 2]], "yeni", false],
  [2, "Zeynep Arslan", 4, 14, [["Kaşarlı Menemen", 2], ["Pastırmalı Menemen", 1], ["Simit", 2], ["Beyaz Peynir Porsiyon", 1], ["Çay", 4]], "hazirlaniyor", false],
  [3, "Burak Şahin", 3, 22, [["Omlet", 1], ["Kaşarlı Tost", 2], ["Portakal Suyu", 2], ["Çay", 1]], "hazir", false],
  [5, "Mert Aydın", 2, 38, [["Kavurmalı Menemen", 1], ["Sahanda Yumurta", 1], ["Türk Kahvesi", 2]], "teslim", true],
  [7, "Zeynep Arslan", 1, 3, [["Sade Menemen", 1], ["Çay", 1]], "yeni", false],
];

for (const [ti, garson, guests, min, ls, durum, hesap] of PLAN) {
  const table = tables[ti % tables.length]!;
  const tabId = crypto.randomUUID(), staffId = by(garson);
  const ev = (e: TabDoc["ev"], at: string): TabDoc => ({ kind: "tab", id: crypto.randomUUID(), tabId, tableId: table.id, at, staffId, approvedBy: null, ev: e } as TabDoc);
  await apply(ev({ type: "open", guests }, ago(min)));
  const lineIds: string[] = [];
  for (const [n, q] of ls) {
    const m = urun(n), lineId = crypto.randomUUID();
    lineIds.push(lineId);
    await apply(ev({ type: "add", lineId, productId: m.id, name: m.name, unitPrice: m.price, vatRate: m.vatRate as never, qtyMilli: q * 1000, options: [], note: null, stationId: null }, ago(min - 1)));
  }
  const ticketId = crypto.randomUUID();
  await apply(ev({ type: "send", ticketId, lineIds, stationId: station?.id ?? null }, ago(min - 2)));
  if (durum !== "yeni") await apply(ev({ type: "kitchen", ticketId, status: "hazirlaniyor" }, ago(min - 3)));
  if (durum === "hazir" || durum === "teslim") await apply(ev({ type: "kitchen", ticketId, status: "hazir" }, ago(Math.max(1, min - 12))));
  if (durum === "teslim") await apply(ev({ type: "kitchen", ticketId, status: "teslim" }, ago(min - 14)));
  if (hesap) await apply(ev({ type: "bill" }, ago(2)));
  console.log(`${table.name}: ${garson}, ${ls.length} kalem, ${durum}${hesap ? ", hesap istendi" : ""}`);
}
await closeDb();
