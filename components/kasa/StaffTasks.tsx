"use client";
// Kasa salonunda bugünün görevleri: personel işaretler, kim yaptığı kaydedilir (online).
import { useEffect, useState } from "react";
import { Check } from "lucide-react";

type Task = { id: string; title: string; note: string | null; doneAt: string | null };

export function StaffTasks({ cashierId }: { cashierId: string | null }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/kasa/gorevler", { cache: "no-store", signal: AbortSignal.timeout(6000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { tasks?: Task[] } | null) => { if (alive) setTasks(j?.tasks ?? []); })
      .catch(() => { if (alive) setTasks([]); });
    return () => { alive = false; };
  }, []);
  if (!tasks || tasks.length === 0) return null;
  const done = tasks.filter((t) => t.doneAt).length;
  const toggle = async (task: Task) => {
    if (!cashierId || busy) return;
    setBusy(task.id);
    setError(null);
    const next = !task.doneAt;
    try {
      const res = await fetch("/api/kasa/gorevler", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: task.id, done: next, staffId: cashierId }), signal: AbortSignal.timeout(6000) });
      if (!res.ok) { setError("Görev kaydedilemedi; tekrar dene."); return; }
      setTasks((old) => old?.map((t) => t.id === task.id ? { ...t, doneAt: next ? new Date().toISOString() : null } : t) ?? old);
    } catch {
      setError("Bağlantı yok; görev işaretlemek için internet gerekir.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <section aria-label="Bugünün görevleri" className="mx-auto mt-3 w-full max-w-5xl px-4 print:hidden">
      <div className="rounded-2xl border border-line bg-surface px-4 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold text-ink">Bugünün görevleri</h2>
          <span className="tabular text-sm text-muted">{done}/{tasks.length} tamam</span>
        </div>
        <ul className="mt-2 divide-y divide-line">
          {tasks.map((t) => (
            <li key={t.id}>
              <button type="button" role="checkbox" aria-checked={Boolean(t.doneAt)} disabled={busy !== null} onClick={() => void toggle(t)} className="flex min-h-12 w-full items-start gap-3 py-2 text-left outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60 disabled:opacity-60">
                <span aria-hidden className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border ${t.doneAt ? "border-ok-action bg-ok-action text-white" : "border-line bg-surface"}`}>{t.doneAt && <Check className="size-4" />}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block break-words text-sm font-medium ${t.doneAt ? "text-muted line-through" : "text-ink"}`}>{t.title}</span>
                  {t.note && <span className="block break-words text-xs text-muted">{t.note}</span>}
                </span>
                {busy === t.id && <span className="text-xs text-muted">…</span>}
              </button>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      </div>
    </section>
  );
}
