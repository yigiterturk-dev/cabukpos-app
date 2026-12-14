// lib/core/menu-paste.ts — Menü metnini ürün satırlarına çevirir (saf, deterministik).
// Örnek: "Çorbalar:\nMercimek 85\nEzogelin 85,00 TL\nAdana Kebap - 320" gibi yapıştırılan listeler.
import { parseTL } from "./money";

export type PasteRow = { name: string; price: string; category: string | null };
export type PasteResult = { rows: PasteRow[]; problems: { line: string; reason: string }[] };

const NAME_MAX = 80;
const ROW_MAX = 300;
const norm = (s: string) => s.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();

/** Satır sonundaki fiyatı ayırır: "Adana 320", "Ayran 25,50 TL", "Pide;160", "Çay\t20". */
export function splitPrice(line: string): { name: string; price: string } | null {
  const m = /^(.*?)[\s\-–—|;\t]+([0-9][0-9.,]*)\s*(?:tl|try|₺)?\s*$/i.exec(line.trim());
  if (!m) return null;
  const name = m[1].trim().replace(/[-–—|;:\t]+$/, "").trim();
  if (!name) return null;
  return { name, price: m[2] };
}

export function parseMenuText(text: string): PasteResult {
  const rows: PasteRow[] = [];
  const problems: PasteResult["problems"] = [];
  const seen = new Set<string>();
  const lines = text.split(/\r?\n/).map((x) => x.trim());
  let category: string | null = null;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (!line) continue;
    if (rows.length >= ROW_MAX) { problems.push({ line, reason: `Tek seferde en fazla ${ROW_MAX} satır.` }); break; }
    const split = splitPrice(line);
    // Kategori başlığı: fiyatsız, kısa ve altındaki ilk dolu satır bir ürünse ("Çorbalar:" / "Ana Yemekler").
    if (!split && !/[0-9]/.test(line) && line.length <= 40) {
      const next = lines.slice(index + 1).find(Boolean);
      if (next && splitPrice(next)) { category = line.replace(/^[#\-–—•*]+\s*/, "").replace(/\s*[:：]$/, "").trim(); continue; }
    }
    if (!split) { problems.push({ line, reason: "Fiyat bulunamadı (ad ve fiyatı aynı satıra yazın)." }); continue; }
    const name = split.name.replace(/\s+/g, " ").trim();
    if (name.length < 2 || name.length > NAME_MAX) { problems.push({ line, reason: `Ürün adı 2–${NAME_MAX} karakter olmalı.` }); continue; }
    const price = parseTL(split.price);
    if (price === null || price <= 0) { problems.push({ line, reason: "Fiyat geçersiz (ör. 85 ya da 85,50)." }); continue; }
    const key = norm(name);
    if (seen.has(key)) { problems.push({ line, reason: "Aynı ürün adı listede iki kez var." }); continue; }
    seen.add(key);
    rows.push({ name, price: String(price), category });
  }
  return { rows, problems };
}
