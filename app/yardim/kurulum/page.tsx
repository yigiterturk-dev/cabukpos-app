import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, FileText, MonitorPlay, Printer, QrCode, ShoppingBag, Store, Users, UtensilsCrossed } from "lucide-react";
import { LogoMark } from "@/components/ui";

export const metadata: Metadata = {
  title: "5 dakikada kurulum · menemen.",
  description: "menemen. kurulum rehberi: hesap, menü, masa, kasa, yazıcı, QR menü ve ilk satış. Adım adım, tek sayfa.",
};

const STEPS = [
  {
    n: 1, Icon: Store, title: "Hesap aç, şubeyi seç",
    body: "menemen.217-216-184-199.sslip.io/kayit → işletme adı, tür (restoran/market), e-posta ve şifre. 14 gün ücretsiz, kart istemez. Panelde şube adı ve adresi Şubeler'den düzenlenir.",
    href: "/kayit", cta: "Hesap aç",
  },
  {
    n: 2, Icon: UtensilsCrossed, title: "Menünü gir",
    body: "Ürünler → “Menüyü yapıştır”: her satıra ürün adı + fiyat yaz, kategori başlıklarını tanır. Excel/CSV varsa “CSV aktar”. Fotoğrafları “Toplu fotoğraf” ile tek seferde yükle.",
    href: "/yonetim/urunler", cta: "Ürünler",
  },
  {
    n: 3, Icon: Users, title: "Personel ve masa",
    body: "Personel → garson/kasiyer ekle, 4 haneli PIN ver. Restoransa Salon → bölge ve masa sayısı (ör. Salon 6, Teras 4). Market ise bu adımı atla.",
    href: "/yonetim/salon", cta: "Salonu kur",
  },
  {
    n: 4, Icon: QrCode, title: "Kasayı bağla",
    body: "Kasa tabletinde menemen.217-216-184-199.sslip.io/kasa aç → “Bu cihazı kasa yap” → PIN belirle. Başka cihaz için Yönetim → Cihazlar → Kasa ekle → kodu /kasa/eslestir ekranına gir.",
    href: "/kasa", cta: "Kasayı aç",
  },
  {
    n: 5, Icon: Printer, title: "Yazıcıyı bağla",
    body: "Kasa bilgisayarına ajanı kur (Yönetim → Donanım → Ajan ekle). Yazıcı adresini gir (ör. 192.168.1.50:9100). Kasa üst şeridinde “Yazıcıyı kur” → “Test fişi yazdır”.",
    href: "/yonetim/donanim", cta: "Donanım",
  },
  {
    n: 6, Icon: ShoppingBag, title: "İlk satış ve gün sonu",
    body: "Kasada PIN → vardiya aç (kasadaki nakit, 0 yazabilirsin). Masaya dokun ya da hızlı satış; ödemede Nakit/Kart seç, para üstü kendiliğinden çıkar. Akşam: Gün sonu.",
    href: "/kasa", cta: "Kasa ekranı",
  },
];

export default function KurulumRehberi() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-10 print:max-w-none print:px-0 print:py-0">
      <header className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 font-semibold tracking-tight"><LogoMark size="sm" />menemen.</Link>
        <Link href="/yardim" className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-ink-2 outline-none hover:bg-surface-2 focus-visible:ring-4 focus-visible:ring-brand-ring/60">Yardım merkezi</Link>
        <a href="/kilavuz/cabukpos-kurulum.pdf" download className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-ink-2 outline-none hover:bg-surface-2 focus-visible:ring-4 focus-visible:ring-brand-ring/60"><FileText aria-hidden className="size-4" />PDF indir</a>
      </header>

      <section className="mt-8 print:mt-0">
        <p className="text-xs font-semibold text-brand">Kurulum rehberi</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink print:text-2xl">5 dakikada kurulum</h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-2">Sırayla altı adım. Her adım tek ekran; takıldığın yerde kasa üst şeridindeki “Takıldım” düğmesi yardımı açar.</p>
      </section>

      <section aria-label="Kurulum videosu" className="mt-6 print:hidden">
        {/** Video ve poster public/kilavuz altında; PDF ile aynı klasörde. */}
        <video controls preload="metadata" poster="/kilavuz/kurulum-poster.png" className="w-full rounded-2xl border border-line bg-espresso shadow-card">
          <source src="/kilavuz/kurulum.mp4" type="video/mp4" />
          Tarayıcın videoyu oynatamıyor; adımlar aşağıda yazılı.
        </video>
      </section>

      <ol className="mt-8 grid gap-4 sm:grid-cols-2 print:grid-cols-2 print:gap-3">
        {STEPS.map(({ n, Icon, title, body, href, cta }) => (
          <li key={n} className="break-inside-avoid rounded-[18px] border border-line bg-surface p-5 shadow-card">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Icon aria-hidden className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-muted">Adım {n}</p>
                <h2 className="font-semibold text-ink">{title}</h2>
              </div>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">{body}</p>
            <Link href={href} className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand outline-none hover:underline print:hidden">{cta}<ArrowRight aria-hidden className="size-4" /></Link>
          </li>
        ))}
      </ol>

      <section className="mt-8 grid gap-4 sm:grid-cols-2 print:hidden">
        <div className="rounded-[18px] border border-line bg-surface p-5">
          <h2 className="flex items-center gap-2 font-semibold"><MonitorPlay aria-hidden className="size-4 text-brand" />Hazır olanlar</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-2">
            {["QR menü + WhatsApp sipariş (Şubeler'de numara)", "TV menü ekranı: /menu/<mağaza>/ekran", "Google yorum daveti (Şubeler'de link)", "Offline satış: internet gitse de durmaz", "Alıştırma: menemen.217-216-184-199.sslip.io/demo/kasa-alistirma"].map((x) => (
              <li key={x} className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-ok" /><span>{x}</span></li>
            ))}
          </ul>
        </div>
        <div className="rounded-[18px] border border-brand/25 bg-brand-soft/40 p-5">
          <h2 className="font-semibold">Günlük rutin</h2>
          <ol className="mt-2 space-y-1.5 text-sm text-ink-2">
            <li>1. Sabah: kasa PIN → vardiya aç.</li>
            <li>2. Gün içinde: masaya dokun, siparişi mutfağa gönder, hesabı kapat.</li>
            <li>3. Akşam: Gün sonu → sayılan nakit → fark raporu.</li>
          </ol>
        </div>
      </section>

      <footer className="mt-10 border-t border-line pt-4 text-sm text-muted print:mt-6">
        Kurulumu biz yapalım: <span className="font-medium text-ink">destek@menemen.com.tr</span> · Takıldığında kasa üst şeridindeki “Takıldım”. Bu sayfa yazdırılabilir; PDF’i indirip dükkânda bırakabilirsin.
      </footer>
    </main>
  );
}
