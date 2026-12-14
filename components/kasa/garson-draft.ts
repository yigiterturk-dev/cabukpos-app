// Garson taslağının cihazda saklanması: sayfa yenilense ya da kasa kilitlense de seçimler durur.
import type { DraftLine } from "@/lib/core/draft";

const KEY = "cz_garson_taslak:";
const MAX_AGE_MS = 4 * 3600_000; // eski taslak fiyat/menü değişmiş olabileceğinden kullanılmaz

export function loadDraft(tableId: string): DraftLine[] {
  try {
    const j = JSON.parse(localStorage.getItem(KEY + tableId) ?? "null") as { at: number; lines: DraftLine[] } | null;
    return j && Date.now() - j.at < MAX_AGE_MS && Array.isArray(j.lines) ? j.lines : [];
  } catch { return []; }
}

export function saveDraft(tableId: string, lines: DraftLine[]) {
  try {
    if (lines.length) localStorage.setItem(KEY + tableId, JSON.stringify({ at: Date.now(), lines }));
    else localStorage.removeItem(KEY + tableId);
  } catch { /* depolama kapalıysa taslak yalnız ekranda yaşar */ }
}
