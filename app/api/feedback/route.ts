// app/api/feedback/route.ts — herkese açık müşteri puanı (sipariş durum ekranı).
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { clientIp, hit } from "@/lib/ratelimit";
import { parseFeedback } from "@/lib/core/feedback";

const UUID = /^[0-9a-f-]{36}$/i;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  if ((await hit(`feedback:${await clientIp()}`, 60)) > 10) return json({ error: "Çok fazla deneme; biraz sonra tekrar deneyin." }, 429);
  const body = (await req.json().catch(() => null)) as { storeId?: unknown; rating?: unknown; note?: unknown } | null;
  if (!body || typeof body.storeId !== "string" || !UUID.test(body.storeId)) return json({ error: "Mağaza geçersiz." }, 400);
  const parsed = parseFeedback(body.rating, body.note);
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  try {
    const rows = (await getDb().execute(sql`select public_add_feedback(${body.storeId}::uuid, ${parsed.value.rating}, ${parsed.value.note}) as ok`)) as unknown as { ok: boolean }[];
    if (!rows[0]?.ok) return json({ error: "Değerlendirme kaydedilemedi." }, 400);
    return json({ ok: true });
  } catch {
    return json({ error: "Değerlendirme kaydedilemedi; tekrar deneyin." }, 500);
  }
}
