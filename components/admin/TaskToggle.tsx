"use client";
// Yönetim: görevi yapıldı/geri al.
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, RotateCcw } from "lucide-react";
import { setTaskDone } from "@/lib/admin/task-actions";

export function TaskToggle({ id, done }: { id: string; done: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} aria-pressed={done} onClick={() => start(async () => { await setTaskDone(id, !done); router.refresh(); })} className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60 disabled:opacity-50 ${done ? "border-line bg-surface text-muted hover:bg-surface-2" : "border-ok/30 bg-ok-soft text-ok hover:bg-ok-soft/70"}`}>
      {done ? <RotateCcw aria-hidden className="size-4" /> : <Check aria-hidden className="size-4" />}
      {pending ? "…" : done ? "Geri al" : "Yapıldı"}
    </button>
  );
}
