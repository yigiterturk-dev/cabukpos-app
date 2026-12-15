"use server";
// Günlük personel görevleri: oluştur, sil, işaretle (yönetim tarafı).
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { schema, withTenant } from "@/db";
import { requireWriter } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { scopedStoreId } from "@/lib/admin/store-scope";
import { istToday } from "@/lib/core/report";

const UUID = /^[0-9a-f-]{36}$/i;
export type TaskState = { error?: string; field?: string; savedAt?: number; ok?: boolean };

export async function createTask(_: TaskState, form: FormData): Promise<TaskState> {
  const a = await requireWriter();
  const title = String(form.get("title") ?? "").trim();
  const note = String(form.get("note") ?? "").trim();
  const dueDate = String(form.get("dueDate") ?? "").trim() || istToday();
  const assigned = String(form.get("assignedStaffId") ?? "").trim() || null;
  if (title.length < 2 || title.length > 80) return { error: "Görev 2–80 karakter olmalı.", field: "title" };
  if (note.length > 300) return { error: "Not en fazla 300 karakter.", field: "note" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return { error: "Tarih geçersiz.", field: "dueDate" };
  if (assigned && !UUID.test(assigned)) return { error: "Personel geçersiz.", field: "assignedStaffId" };
  const err = await withTenant(a.tenantId, async (tx) => {
    const storeId = await scopedStoreId(tx, a.tenantId, a.storeId);
    if (!storeId) return { error: "Önce bir şube seçin.", field: "" } as TaskState;
    if (assigned) {
      const [s] = await tx.select({ id: schema.staff.id }).from(schema.staff).where(and(eq(schema.staff.id, assigned), eq(schema.staff.active, true))).limit(1);
      if (!s) return { error: "Personel bulunamadı.", field: "assignedStaffId" } as TaskState;
    }
    await tx.insert(schema.staffTasks).values({ tenantId: a.tenantId, storeId, title, note: note || null, dueDate, assignedStaffId: assigned });
    await audit(tx, a.tenantId, `user:${a.id}`, "task.create", { title, dueDate, storeId });
    return null;
  });
  if (err) return err;
  revalidatePath("/yonetim/gorevler");
  return { savedAt: Date.now() };
}

export async function deleteTask(id: string): Promise<void> {
  const a = await requireWriter();
  if (!UUID.test(id)) return;
  await withTenant(a.tenantId, async (tx) => {
    await tx.delete(schema.staffTasks).where(eq(schema.staffTasks.id, id));
    await audit(tx, a.tenantId, `user:${a.id}`, "task.delete", { id });
  });
  revalidatePath("/yonetim/gorevler");
}

export async function setTaskDone(id: string, done: boolean): Promise<{ ok: true } | { error: string }> {
  const a = await requireWriter();
  if (!UUID.test(id)) return { error: "Görev bulunamadı." };
  const r = await withTenant(a.tenantId, async (tx) => {
    const [row] = await tx.update(schema.staffTasks).set({ doneAt: done ? new Date() : null, doneBy: null }).where(eq(schema.staffTasks.id, id)).returning({ id: schema.staffTasks.id });
    if (!row) return { error: "Görev bulunamadı." } as const;
    await audit(tx, a.tenantId, `user:${a.id}`, done ? "task.done" : "task.reopen", { id });
    return { ok: true } as const;
  });
  revalidatePath("/yonetim/gorevler");
  revalidatePath("/kasa");
  return r;
}
