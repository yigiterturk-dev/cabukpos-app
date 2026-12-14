// app/menu/[storeId]/foto/[productId]/route.ts — QR menü ürün fotoğrafı (herkese açık, önbelleklenebilir).
import { sql } from "drizzle-orm";
import { getDb } from "@/db";

const UUID = /^[0-9a-f-]{36}$/i;
const CACHE = "public, max-age=604800, stale-while-revalidate=86400";

export async function GET(req: Request, { params }: { params: Promise<{ storeId: string; productId: string }> }) {
  const { storeId, productId } = await params;
  if (!UUID.test(storeId) || !UUID.test(productId)) return new Response(null, { status: 404 });
  const rows = (await getDb().execute(sql`select mime, data, extract(epoch from updated_at)::bigint as at from public_product_photo(${storeId}::uuid, ${productId}::uuid)`)) as unknown as { mime: string; data: Buffer; at: string | number }[];
  const row = rows[0];
  if (!row) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const etag = `"${productId}-${Number(row.at)}"`;
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": CACHE } });
  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": row.mime,
      "Content-Length": String(row.data.length),
      "Cache-Control": CACHE,
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
