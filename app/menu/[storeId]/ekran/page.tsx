import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { menuByStore } from "@/lib/kiosk";
import { isCurrency } from "@/lib/core/money";
import { TvBoard } from "./TvBoard";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ storeId: string }> }): Promise<Metadata> {
  const { storeId } = await params;
  const m = await menuByStore(storeId);
  return { title: m ? `${m.store} · Menü ekranı` : "Menü ekranı", robots: { index: false, follow: false } };
}

export default async function MenuScreen({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const menu = await menuByStore(storeId);
  if (!menu) notFound();
  const [row] = await getDb().select({ currency: schema.tenants.currency }).from(schema.stores).innerJoin(schema.tenants, eq(schema.tenants.id, schema.stores.tenantId)).where(eq(schema.stores.id, storeId));
  const currency = isCurrency(row?.currency) ? row.currency : "TRY";
  return <TvBoard storeId={storeId} tenant={menu.tenant} store={menu.store} categories={menu.categories} products={menu.products} currency={currency} />;
}
