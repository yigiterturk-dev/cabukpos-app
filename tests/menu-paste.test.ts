// lib/core/menu-paste.ts testleri
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMenuText, splitPrice } from "@/lib/core/menu-paste";

test("menü metni: ad + fiyat, kategori başlığı, farklı ayraçlar", () => {
  const r = parseMenuText("Çorbalar:\nMercimek 85\nEzogelin 85,00 TL\n\nAna Yemekler\nAdana Kebap - 320\nPide;160\nÇay\t20\n");
  assert.deepEqual(r.rows.map((x) => [x.name, Number(x.price), x.category]), [
    ["Mercimek", 8500, "Çorbalar"],
    ["Ezogelin", 8500, "Çorbalar"],
    ["Adana Kebap", 32000, "Ana Yemekler"],
    ["Pide", 16000, "Ana Yemekler"],
    ["Çay", 2000, "Ana Yemekler"],
  ]);
  assert.equal(r.problems.length, 0);
});

test("menü metni: geçersiz fiyat ve tekrar bildirilir; fiyatsız başlık kategori olur", () => {
  const r = parseMenuText("Servis\nAyran 0\nAyran 25\nAyran 30\n");
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].category, "Servis");
  assert.equal(r.problems.length, 2);
});

test("fiyat ayırma: tire, iki nokta ve TL soneki", () => {
  assert.deepEqual(splitPrice("Künefe — 140,00 TL"), { name: "Künefe", price: "140,00" });
  assert.deepEqual(splitPrice("Türk Kahvesi: 60"), { name: "Türk Kahvesi", price: "60" });
  assert.equal(splitPrice("Sadece isim"), null);
});
