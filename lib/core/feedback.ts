// lib/core/feedback.ts — müşteri puanı doğrulaması (saf).
export type FeedbackValue = { rating: number; note: string | null };

export function parseFeedback(rating: unknown, note: unknown): { ok: true; value: FeedbackValue } | { ok: false; error: string } {
  const r = typeof rating === "number" ? rating : Number(rating);
  if (!Number.isInteger(r) || r < 1 || r > 5) return { ok: false, error: "Puan 1–5 arasında olmalı." };
  const raw = typeof note === "string" ? note : "";
  const text = raw.trim().replace(/\s+/g, " ");
  if (text.length > 500) return { ok: false, error: "Not en fazla 500 karakter olabilir." };
  return { ok: true, value: { rating: r, note: text || null } };
}
