import Link from "next/link";
import { LegalFooter } from "@/components/Legal";
import { SkipToContent } from "@/components/SkipToContent";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
    <SkipToContent />
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="hidden border-r border-line bg-surface-2 lg:flex lg:flex-col lg:items-center lg:justify-center lg:p-12">
        {/* eslint-disable-next-line @next/next/no-img-element -- statik tek logo, optimizasyon gerekmez */}
        <img src="/menemen-logo.png" alt="menemen." width={320} height={324} className="logo-ink size-80 object-contain" />
        <p className="mt-10 font-mono text-xs text-muted">Kasa · Salon · Mutfak · Yönetim</p>
      </aside>
      <main className="flex flex-col px-4 py-8 sm:px-8">
        <Link href="/" aria-label="menemen." className="self-start rounded outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60 lg:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/menemen-logo.png" alt="" width={64} height={65} className="logo-ink size-16 object-contain" />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">{children}</div>
        <Link href="/yardim" className="mx-auto mb-2 inline-flex min-h-11 items-center rounded px-1 text-xs text-muted underline outline-none hover:text-ink focus-visible:ring-4 focus-visible:ring-brand-ring/60">Kullanım kılavuzu</Link>
        <LegalFooter />
      </main>
    </div>
    </>
  );
}
