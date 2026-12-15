import { sql } from "drizzle-orm";
import { withTenant } from "@/db";
import { requireAdmin } from "@/lib/auth/session";
import { scopedStoreId } from "@/lib/admin/store-scope";
import { moneyFormatter } from "@/lib/admin/currency";
import { formatPhone } from "@/lib/core/delivery";
import { Card, Empty, PageHeader } from "@/components/ui";
import { CollectForm } from "@/components/admin/CollectForm";

export const dynamic = "force-dynamic";

type BalanceRow = { id: string; name: string; phone: string; balance: number; last_at: Date | null };
type LedgerRow = { id: string; name: string; kind: string; amount: number; note: string | null; at: Date };

const dt = (d: Date) => d.toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" });

export default async function Cari() {
  const a = await requireAdmin();
  const money = await moneyFormatter(a.tenantId);
  const { balances, recent } = await withTenant(a.tenantId, async (tx) => {
    const storeId = await scopedStoreId(tx, a.tenantId, a.storeId);
    const balances = (await tx.execute(sql`
      select c.id, c.name, c.phone,
             coalesce(sum(case when l.kind = 'borc' then l.amount else -l.amount end), 0)::int as balance,
             max(l.created_at) as last_at
      from customers c join customer_ledger l on l.customer_id = c.id
      where true ${storeId ? sql`and l.store_id = ${storeId}` : sql``}
      group by c.id, c.name, c.phone
      having coalesce(sum(case when l.kind = 'borc' then l.amount else -l.amount end), 0) > 0
      order by balance desc, c.name
      limit 200`)) as unknown as BalanceRow[];
    const recent = (await tx.execute(sql`
      select l.id, c.name, l.kind, l.amount, l.note, l.created_at as at
      from customer_ledger l join customers c on c.id = l.customer_id
      where true ${storeId ? sql`and l.store_id = ${storeId}` : sql``}
      order by l.created_at desc
      limit 20`)) as unknown as LedgerRow[];
    return { balances, recent };
  });
  const total = balances.reduce((sum, row) => sum + Number(row.balance), 0);
  return (
    <>
      <PageHeader title="Cari hesap" desc="Veresiye bakiyeleri. Tahsilat yapınca bakiye düşer; her kayıt denetimde görünür." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card className="p-5"><div className="text-xs font-semibold text-muted">Toplam alacak</div><div className="tabular mt-2 font-display text-3xl font-semibold text-ink">{money(total)}</div><div className="mt-1 text-sm text-muted">{balances.length} müşteri</div></Card>
        <Card className="p-5"><div className="text-xs font-semibold text-muted">Nasıl çalışır</div><p className="mt-2 text-sm text-ink-2">Kasada ödeme yöntemi <b>Veresiye</b> seçilirse müşteriye borç yazılır. Müşteri ödediğinde buradan tahsil et; bakiye kapanır.</p></Card>
      </div>
      {balances.length === 0 ? (
        <Empty>Henüz veresiye bakiyesi yok. Kasada “Veresiye” ile satış yapıldığında burada görünür.</Empty>
      ) : (
        <Card className="mb-8 divide-y divide-line">
          {balances.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium text-ink">{row.name}</p>
                <p className="text-sm text-muted"><span className="tabular">{formatPhone(row.phone)}</span>{row.last_at ? ` · son hareket ${dt(row.last_at)}` : ""}</p>
              </div>
              <div className="tabular mr-2 text-right text-lg font-semibold text-bad">{money(Number(row.balance))}</div>
              <CollectForm customerId={row.id} balance={Number(row.balance)} />
            </div>
          ))}
        </Card>
      )}
      {recent.length > 0 && (
        <section aria-label="Son cari hareketleri">
          <h2 className="mb-2 font-semibold text-ink">Son hareketler</h2>
          <Card className="divide-y divide-line">
            {recent.map((row) => (
              <div key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${row.kind === "borc" ? "bg-bad-soft text-bad" : "bg-ok-soft text-ok"}`}>{row.kind === "borc" ? "Borç" : "Tahsilat"}</span>
                <span className="min-w-0 flex-1 break-words"><span className="font-medium">{row.name}</span>{row.note ? <span className="text-muted"> · {row.note}</span> : null}</span>
                <span className={`tabular shrink-0 font-semibold ${row.kind === "borc" ? "text-bad" : "text-ok"}`}>{row.kind === "borc" ? "+" : "−"}{money(Number(row.amount))}</span>
                <span className="tabular shrink-0 text-xs text-muted">{dt(row.at)}</span>
              </div>
            ))}
          </Card>
        </section>
      )}
    </>
  );
}
