"use client";
// Yönetim: görev ekleme formu.
import { useRef, useState } from "react";
import { useFormAction } from "@/components/useFormAction";
import { createTask, type TaskState } from "@/lib/admin/task-actions";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { Select } from "@/components/Select";

const Err = ({ s, f }: { s: TaskState; f: string }) => s.field === f && s.error ? <p className="mt-1 text-sm text-bad" role="alert">{s.error}</p> : null;

export function TaskForm({ today, staff }: { today: string; staff: { value: string; label: string }[] }) {
  const { state, pending, onSubmit } = useFormAction(createTask, {} as TaskState);
  const formRef = useRef<HTMLFormElement>(null);
  const [edited, setEdited] = useState(false);
  const s = edited || pending ? ({} as TaskState) : state;
  return (
    <form ref={formRef} onChangeCapture={() => setEdited(true)} onSubmit={(e) => { setEdited(false); onSubmit(e); }} aria-busy={pending} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Field label="Görev" hint="2–80 karakter"><Input name="title" minLength={2} maxLength={80} required placeholder="Ör. Açılış temizliği" aria-invalid={s.field === "title" && !!s.error || undefined} /></Field><Err s={s} f="title" /></div>
        <div><Field label="Tarih"><Input name="dueDate" type="date" defaultValue={today} required aria-invalid={s.field === "dueDate" && !!s.error || undefined} /></Field><Err s={s} f="dueDate" /></div>
        <div><Field label="Kim yapacak" hint="Boş = herkes"><Select name="assignedStaffId" options={[{ value: "", label: "Herkes" }, ...staff]} defaultValue="" onChange={() => setEdited(true)} /></Field><Err s={s} f="assignedStaffId" /></div>
        <div><Field label="Not" hint="İsteğe bağlı · en fazla 300"><Input name="note" maxLength={300} placeholder="Ör. Bulaşık deterjanı bitti" /></Field><Err s={s} f="note" /></div>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Ekleniyor…" : "Görev ekle"}</Button>
        {state.savedAt && !edited && !pending && !state.error && <span className="text-sm text-ok" role="status">Görev eklendi.</span>}
      </div>
    </form>
  );
}
