// lib/admin/photo.ts — Ürün fotoğrafı veri URL doğrulaması (yalnız sunucu; Buffer kullanır).
export type PhotoValue = { mime: "image/jpeg" | "image/png" | "image/webp"; data: Buffer };
export type PhotoOut = { ok: true; value: PhotoValue } | { ok: false; error: string };

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

/** data:image/...;base64,... → bayt. Sınır: 1,5 MB çözülmüş veri, en az 200 bayt. */
export function parsePhoto(dataUrl: string): PhotoOut {
  const m = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
  if (!m || !ALLOWED.has(m[1].toLowerCase())) return { ok: false, error: "Fotoğraf JPEG, PNG ya da WebP olmalı." };
  const data = Buffer.from(m[2], "base64");
  if (data.length < 200) return { ok: false, error: "Fotoğraf okunamadı; başka bir dosya seçin." };
  if (data.length > 1_500_000) return { ok: false, error: "Fotoğraf çok büyük (en fazla 1,5 MB)." };
  return { ok: true, value: { mime: m[1].toLowerCase() as PhotoValue["mime"], data } };
}
