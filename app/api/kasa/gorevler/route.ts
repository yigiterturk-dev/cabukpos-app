// app/api/kasa/gorevler/route.ts — kasa: bugünün personel görevleri (cihaz çerezli, online).
import { and, asc, eq } from "drizzle-orm";
import { getDevice } from "@/lib/auth/kasa";
import { schema, withTenant } from "@/db";
import { istToday } from "@/lib/core/report";
import { hit } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };
const UUID = /^[0-9a-f-]{36}$/i;

async function device() {
  const d = await getDevice();
  if (!d) return null;
  if (d.role !== "kasa" && d.role !== "garson") return null;
  if ((await hit(`gorev:${d.id}`, 60)) > 120) return null;
  return d;
}

export async function GET() {
  const d = await device();
  if (!d) return Response.json({ error: "cihaz" }, { status: 401, headers: noStore });
  const today = istToday();
  const tasks = await withTenant(d.tenantId, (tx) => tx.select({ id: schema.staffTasks.id, title: schema.staffTasks.title, note: schema.staffTasks.note, doneAt: schema.staffTasks.doneAt })
    .from(schema.staffTasks)
    .where(and(eq(schema.staffTasks.storeId, d.storeId), eq(schema.staffTasks.dueDate, today)))
    .orderBy(asc(schema.staffTasks.createdAt)));
  return Response.json({ tasks }, { headers: noStore });
}

export async function POST(req: Request) {
  const d = await device();
  if (!d) return Response.json({ error: "cihaz" }, { status: 401, headers: noStore });
  const body = (await req.json().catch(() => null)) as { id?: unknown; done?: unknown; staffId?: unknown } | null;
  if (!body || typeof body.id !== "string" || !UUID.test(body.id) || typeof body.staffId !== "string" || !UUID.test(body.staffId) || typeof body.done !== "boolean") return Response.json({ error: "istek" }, { status: 400, headers: noStore });
  const today = istToday();
  const result = await withTenant(d.tenantId, async (tx) => {
    const [staff] = await tx.select({ id: schema.staff.id }).from(schema.staff).where(and(eq(schema.staff.id, body.staffId as string), eq(schema.staff.active, true))).limit(1);
    if (!staff) return { error: "personel" } as const;
    const [row] = await tx.update(schema.staffTasks)
      .set({ doneAt: body.done ? new Date() : null, doneBy: body.done ? staff.id : null })
      .where(and(eq(schema.staffTasks.id, body.id as string), eq(schema.staffTasks.storeId, d.storeId), eq(schema.staffTasks.dueDate, today)))
      .returning({ id: schema.staffTasks.id, doneAt: schema.staffTasks.doneAt });
    if (!row) return { error: "gorev" } as const;
    await audit(tx, d.tenantId, `staff:${staff.id}`, body.done ? "task.done" : "task.reopen", { id: row.id });
    return { ok: true as const, doneAt: row.doneAt };
  });
  if ("error" in result) return Response.json(result, { status: 404, headers: noStore });
  return Response.json(result, { headers: noStore });
}
