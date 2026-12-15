import Link from "next/link";
import { LoginForm } from "../AuthForms";

export default function Giris() {
  return (
    <>
      <h1 id="main-content" tabIndex={-1} className="rounded-sm font-display text-3xl font-semibold tracking-tight outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60">Yönetim girişi</h1>
      <p className="mb-8 mt-2 text-sm text-muted">Menü, masalar, stok ve raporlar</p>
      <LoginForm />
      <div className="mt-8 flex items-center justify-between gap-4 border-t border-line pt-6 text-sm">
        <span className="text-muted">Kasa cihazındasınız</span>
        <Link href="/kasa" className="inline-flex min-h-11 items-center rounded px-1 font-medium text-ink underline underline-offset-4 outline-none hover:text-brand-hover focus-visible:ring-4 focus-visible:ring-brand-ring/60">Kasaya geç</Link>
      </div>
    </>
  );
}
