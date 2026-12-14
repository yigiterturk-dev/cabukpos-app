// lib/core/draft.ts — Garson taslağı: "Mutfağa gönder"e basılana dek seçimler olay üretmez (adet değişimi iptal kaydı doğurmaz,
// aynı ürün tek satırda toplanır). Saf; saklama components/kasa/garson-draft.ts'de.
import { sendByStation } from "./platform";
import type { MergeLine, TabEv } from "./tab";

export type DraftLine = Omit<MergeLine, "qtyMilli" | "sent"> & { qty: number };
export const DRAFT_MAX_QTY = 99;

const sameItem = (a: DraftLine, b: DraftLine) => a.productId === b.productId && a.unitPrice === b.unitPrice && a.note === b.note
  && a.options.map((o) => o.id).sort().join() === b.options.map((o) => o.id).sort().join();

/** Aynı ürün + seçenek + not varsa adedi artırır, yoksa satır ekler. */
export function addDraft(lines: DraftLine[], line: DraftLine): DraftLine[] {
  const had = lines.find((l) => sameItem(l, line));
  if (!had) return [...lines, line];
  return lines.map((l) => (l === had ? { ...l, qty: Math.min(DRAFT_MAX_QTY, l.qty + line.qty) } : l));
}

/** Adedi değiştirir; 0'a inen satır silinir. */
export const stepDraft = (lines: DraftLine[], lineId: string, delta: number): DraftLine[] =>
  lines.map((l) => (l.lineId === lineId ? { ...l, qty: Math.min(DRAFT_MAX_QTY, l.qty + delta) } : l)).filter((l) => l.qty > 0);

export const draftCount = (lines: DraftLine[]) => lines.reduce((a, l) => a + l.qty, 0);
export const draftTotal = (lines: DraftLine[]) => lines.reduce((a, l) => a + l.unitPrice * l.qty, 0);

/** Taslak + adisyonda bekleyen gönderilmemiş satırlar → tek seferde yazılacak olaylar. */
export function draftEvents(lines: DraftLine[], waiting: { lineId: string; stationId: string | null }[], tabOpen: boolean, newId: () => string): TabEv[] {
  if (!lines.length && !waiting.length) return [];
  return [
    ...(tabOpen ? [] : [{ type: "open" as const, guests: 0 }]),
    ...lines.map(({ qty, ...l }) => ({ type: "add" as const, ...l, qtyMilli: qty * 1000 })),
    ...sendByStation([...waiting, ...lines], newId),
  ];
}
