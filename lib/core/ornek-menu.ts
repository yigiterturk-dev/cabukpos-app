// Örnek menü verisi (saf): yeni işletmenin soğuk başlangıcını kırmak için tek tıkla kategori + ürün seti.
// Fiyatlar kuruş; KDV Türkiye oranları (1 temel gıda, 10 yiyecek/içecek). Yalnız ürün listesi boşken yüklenir.
export type OrnekUrun = { name: string; price: number; vatRate: 1 | 10 | 20; kind?: "adet" | "tartili"; quick?: boolean };
export type OrnekKategori = { name: string; urunler: OrnekUrun[] };
export type OrnekMenu = { kategoriler: OrnekKategori[] };

export const ORNEK_MENULER: Record<"restoran" | "market", OrnekMenu> = {
  restoran: {
    kategoriler: [
      { name: "Menemenler", urunler: [
        { name: "Sade Menemen", price: 12000, vatRate: 10, quick: true },
        { name: "Sucuklu Menemen", price: 15000, vatRate: 10, quick: true },
        { name: "Kaşarlı Menemen", price: 14500, vatRate: 10, quick: true },
        { name: "Pastırmalı Menemen", price: 18000, vatRate: 10 },
        { name: "Kavurmalı Menemen", price: 17500, vatRate: 10 },
      ] },
      { name: "Yumurtalar", urunler: [
        { name: "Sahanda Yumurta", price: 8000, vatRate: 10 },
        { name: "Omlet", price: 9500, vatRate: 10 },
        { name: "Haşlanmış Yumurta", price: 5000, vatRate: 10 },
      ] },
      { name: "Kahvaltılık", urunler: [
        { name: "Tost", price: 8000, vatRate: 10, quick: true },
        { name: "Kaşarlı Tost", price: 9500, vatRate: 10, quick: true },
        { name: "Simit", price: 2500, vatRate: 1, quick: true },
        { name: "Beyaz Peynir Porsiyon", price: 6000, vatRate: 1 },
        { name: "Zeytin Porsiyon", price: 4500, vatRate: 1 },
      ] },
      { name: "İçecekler", urunler: [
        { name: "Çay", price: 1500, vatRate: 10, quick: true },
        { name: "Türk Kahvesi", price: 6000, vatRate: 10, quick: true },
        { name: "Ayran", price: 3000, vatRate: 10, quick: true },
        { name: "Su 0,5 L", price: 1500, vatRate: 1, quick: true },
        { name: "Portakal Suyu", price: 7000, vatRate: 10 },
      ] },
    ],
  },
  market: {
    kategoriler: [
      { name: "İçecekler", urunler: [
        { name: "Su 5 L", price: 3500, vatRate: 1, quick: true },
        { name: "Kola 1 L", price: 4500, vatRate: 10, quick: true },
        { name: "Ayran 300 ml", price: 2500, vatRate: 10, quick: true },
        { name: "Meyve Suyu 1 L", price: 4200, vatRate: 10 },
      ] },
      { name: "Atıştırmalık", urunler: [
        { name: "Cips 110 g", price: 4200, vatRate: 10, quick: true },
        { name: "Karışık Kuruyemiş 250 g", price: 6500, vatRate: 10 },
        { name: "Bisküvi", price: 1800, vatRate: 1 },
        { name: "Çikolata", price: 2500, vatRate: 1 },
      ] },
      { name: "Temel Gıda", urunler: [
        { name: "Ekmek", price: 1500, vatRate: 1, quick: true },
        { name: "Süt 1 L", price: 3200, vatRate: 1, quick: true },
        { name: "Yumurta 10'lu", price: 6500, vatRate: 1 },
        { name: "Beyaz Peynir 500 g", price: 14500, vatRate: 1 },
        { name: "Zeytinyağı 1 L", price: 32000, vatRate: 1 },
        { name: "Domates", price: 2990, vatRate: 1, kind: "tartili" },
      ] },
    ],
  },
};
