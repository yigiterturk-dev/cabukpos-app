"use server";
// Cari (veresiye) tahsilatı: müşteri borcunu azaltan defter kaydı.
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { schema, withTenant } from "@/db";
import { requireWriter } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { scopedStoreId } from "@/lib/admin/store-scope";

const UUID = /^[0-9a-f-]{36}$/i;
export type CariState = { error?: string; ok?: boolean };

export async function collectDebt(customerId: string, amountKurus: number, note?: string): Promise<CariState> {
  const a = await requireWriter();
  if (!UUID.test(customerId)) return { error: "Müşteri bulunamadı." };
  if (!Number.isInteger(amountKurus) || amountKurus <= 0 || amountKurus > 100_000_000) return { error: "Tutar geçersiz (0,01–1.000.000,00)." };
  const result = await withTenant(a.tenantId, async (tx) => {
    const storeId = await scopedStoreId(tx, a.tenantId, a.storeId);
    if (!storeId) return { error: "Tahsilat için önce bir şube seçin." };
    const [c] = await tx.select({ id: schema.customers.id }).from(schema.customers).where(eq(schema.customers.id, customerId)).limit(1);
    if (!c) return { error: "Müşteri bulunamadı." };
    await tx.insert(schema.customerLedger).values({ tenantId: a.tenantId, storeId, customerId, kind: "tahsilat", amount: amountKurus, note: (note ?? "").trim().slice(0, 200) || "tahsilat" });
    await audit(tx, a.tenantId, `user:${a.id}`, "cari.collect", { customerId, amount: amountKurus });
    return { ok: true as const };
  });
  revalidatePath("/yonetim/cari");
  return result;
}
