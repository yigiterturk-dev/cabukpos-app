import Link from "next/link";
import { and, asc, eq, gte } from "drizzle-orm";
import { schema, withTenant } from "@/db";
import { requireWriter } from "@/lib/auth/session";
import { scopedStoreId } from "@/lib/admin/store-scope";
import { istToday } from "@/lib/core/report";
import { deleteTask } from "@/lib/admin/task-actions";
import { Card, Empty, PageHeader, buttonClass } from "@/components/ui";
import { ConfirmActionForm } from "@/components/admin/ConfirmActionForm";
import { TaskForm } from "@/components/admin/TaskForm";
import { TaskToggle } from "@/components/admin/TaskToggle";

export const dynamic = "force-dynamic";

const dayLabel = (d: string, today: string) => d === today ? "Bugün" : new Date(`${d}T00:00:00+03:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "short" });

export default async function Gorevler() {
  const a = await requireWriter();
  const today = istToday();
  const data = await withTenant(a.tenantId, async (tx) => {
    const storeId = await scopedStoreId(tx, a.tenantId, a.storeId);
    if (!storeId) return { storeId, tasks: [], staff: [] as { id: string; name: string }[] };
    const tasks = await tx.select().from(schema.staffTasks).where(and(eq(schema.staffTasks.storeId, storeId), gte(schema.staffTasks.dueDate, today))).orderBy(asc(schema.staffTasks.dueDate), asc(schema.staffTasks.createdAt)).limit(100);
    const staff = await tx.select({ id: schema.staff.id, name: schema.staff.name }).from(schema.staff).where(eq(schema.staff.active, true)).orderBy(asc(schema.staff.name));
    return { storeId, tasks, staff };
  });
  if (!data.storeId) {
    return (
      <>
        <PageHeader title="Günlük görevler" desc="Açılış kontrolü, temizlik, sayım. Kasada personel işaretler." />
        <Empty action={<Link href="/yonetim/subeler" className={buttonClass("primary")}>Şube oluştur</Link>}>Görev eklemek için önce bir şube gerekli.</Empty>
      </>
    );
  }
  const staffName = new Map(data.staff.map((s) => [s.id, s.name]));
  const groups = new Map<string, typeof data.tasks>();
  for (const t of data.tasks) groups.set(t.dueDate, [...(groups.get(t.dueDate) ?? []), t]);
  return (
    <>
      <PageHeader title="Günlük görevler" desc="Açılış kontrolü, temizlik, sayım. Kasada personel işaretler; kimin ne zaman yaptığı kaydedilir." />
      <Card className="mb-6 p-5">
        <h2 className="mb-3 font-semibold">Yeni görev</h2>
        <TaskForm today={today} staff={data.staff.map((s) => ({ value: s.id, label: s.name }))} />
      </Card>
      {groups.size === 0 ? (
        <Empty>Bugün ve sonrası için görev yok. Yukarıdan ekleyin; kasada “Bugünün görevleri” olarak görünür.</Empty>
      ) : (
        <div className="space-y-6">
          {[...groups].map(([date, tasks]) => (
            <section key={date} aria-label={dayLabel(date, today)}>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="font-semibold text-ink">{dayLabel(date, today)}</h2>
                <span className="text-sm text-muted">{tasks.filter((t) => t.doneAt).length}/{tasks.length} tamam</span>
              </div>
              <Card className="divide-y divide-line">
                {tasks.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className={`break-words font-medium ${t.doneAt ? "text-muted line-through" : "text-ink"}`}>{t.title}</p>
                      <p className="text-sm text-muted">
                        {t.assignedStaffId ? staffName.get(t.assignedStaffId) ?? "Personel" : "Herkes"}
                        {t.note ? ` · ${t.note}` : ""}
                        {t.doneAt ? ` · ${t.doneBy ? `${staffName.get(t.doneBy) ?? "Personel"} yaptı` : "yapıldı"} · ${new Date(t.doneAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" })}` : ""}
                      </p>
                    </div>
                    <TaskToggle id={t.id} done={Boolean(t.doneAt)} />
                    <ConfirmActionForm action={deleteTask.bind(null, t.id)} ariaLabel={`Görevi sil: ${t.title}`} label="Sil" prompt={`“${t.title}” görevi silinecek. Devam etmek istiyor musunuz?`} className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm text-bad underline outline-none hover:bg-bad-soft focus-visible:ring-4 focus-visible:ring-bad/20" />
                  </div>
                ))}
              </Card>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
