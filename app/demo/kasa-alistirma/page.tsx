import type { Metadata } from "next";
import { PracticeClient } from "./PracticeClient";

export const metadata: Metadata = {
  title: "ÇabukPOS · Kasa alıştırması",
  description: "Garson siparişi ve hesap kapatmayı kayıt olmadan dene. Hiçbir şey kaydedilmez.",
};

export default function KasaAlistirma() {
  return <PracticeClient />;
}
