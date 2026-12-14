"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft } from "lucide-react";
import { setupOwnRegister, type SetupState } from "@/lib/kasa/setup-actions";
import { useFormAction } from "@/components/useFormAction";
import { Button, Field, Input } from "@/components/ui";
import { PasswordInput } from "@/components/PasswordInput";
import { inspectRegisterSwitch } from "@/lib/offline/register-switch";

const focus = "outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60";

/** İki adımlı kurulum: 1) kim kullanacak + PIN, 2) kasa adı + özet. Tek form, tek gönderim. */
export function RegisterSetupForm({ name, paired, pairedDeviceId }: { name: string; paired: boolean; pairedDeviceId: string | null }) {
  const submit = async (state: SetupState, form: FormData): Promise<SetupState> => {
    try {
      const problem = await inspectRegisterSwitch(pairedDeviceId);
      if (problem) return { error: problem };
    } catch { return { error: "Yerel kasa durumu kontrol edilemedi. Veri silinmedi; yeniden deneyin." }; }
    return setupOwnRegister(state, form);
  };
  const { state, pending, onSubmit } = useFormAction(submit, {} as SetupState);
  const [step, setStep] = useState<1 | 2>(1);
  const [errors, setErrors] = useState<{ name?: string; pin?: string; deviceName?: string }>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [summary, setSummary] = useState({ name, deviceName: "Kasa 1", pin: "" });
  const read = (): { name: string; deviceName: string; pin: string; confirmPin: string } => {
    const form = formRef.current;
    const get = (n: string) => form?.querySelector<HTMLInputElement>(`input[name="${n}"]`)?.value ?? "";
    return { name: get("name").trim(), deviceName: get("deviceName").trim(), pin: get("pin").trim(), confirmPin: get("confirmPin").trim() };
  };
  const next = () => {
    const v = read();
    const e: typeof errors = {};
    if (v.name.length < 2 || v.name.length > 60) e.name = "Kasada görünecek ad 2–60 karakter olmalı.";
    if (v.pin && !/^\d{4,6}$/.test(v.pin)) e.pin = "PIN 4–6 rakam olmalı. İstersen boş bırak.";
    if (v.pin && v.confirmPin !== v.pin) e.pin = "İki PIN birbirini tutmuyor.";
    if (!paired && (v.deviceName.length < 2 || v.deviceName.length > 40)) e.deviceName = "Kasa adı 2–40 karakter olmalı.";
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setSummary({ name: v.name, deviceName: paired ? "Mevcut kasa" : v.deviceName, pin: v.pin ? "••••".slice(0, v.pin.length) : "" });
    setStep(2);
  };
  return <form ref={formRef} method="post" onSubmit={(event) => { if (step === 1) { event.preventDefault(); next(); return; } onSubmit(event); }} className="space-y-5" aria-busy={pending}>
    <ol className="flex items-center gap-2 text-xs font-medium text-muted" aria-label="Kurulum adımları">
      {[1, 2].map((n) => <li key={n} aria-current={step === n ? "step" : undefined} className={`flex items-center gap-1.5 ${step >= n ? "text-brand" : ""}`}><span className={`grid size-6 place-items-center rounded-full border text-[11px] ${step > n ? "border-brand bg-brand-soft text-brand" : step === n ? "border-brand text-brand" : "border-line"}`}>{step > n ? <Check aria-hidden className="size-3.5" /> : n}</span>{n === 1 ? "Kim kullanacak" : "Kasa adı"}</li>)}
    </ol>

    <fieldset className={`m-0 min-w-0 space-y-4 border-0 p-0 ${step === 1 ? "" : "hidden"}`}>
      <legend className="sr-only">Kim kullanacak</legend>
      <Field label="Kasada görünecek ad" hint="Personelin ekranda göreceği isim">
        <Input name="name" defaultValue={name} minLength={2} maxLength={60} autoComplete="name" aria-invalid={errors.name ? true : undefined} aria-describedby={errors.name ? "setup-name-error" : undefined} />
      </Field>
      {errors.name && <p id="setup-name-error" role="alert" className="text-sm text-bad">{errors.name}</p>}
      <Field label="Kasa PIN’i" hint="4–6 rakam. İstersen boş bırak; kasada adına dokunarak girilir.">
        <PasswordInput name="pin" inputMode="numeric" maxLength={6} autoComplete="new-password" aria-invalid={errors.pin ? true : undefined} aria-describedby={errors.pin ? "setup-pin-error" : undefined} />
      </Field>
      <Field label="PIN'i tekrar gir">
        <PasswordInput name="confirmPin" inputMode="numeric" maxLength={6} autoComplete="new-password" aria-invalid={errors.pin ? true : undefined} aria-describedby={errors.pin ? "setup-pin-error" : undefined} />
      </Field>
      {errors.pin && <p id="setup-pin-error" role="alert" className="text-sm text-bad">{errors.pin}</p>}
      {paired && <input type="hidden" name="deviceName" value="Mevcut kasa" />}
    </fieldset>

    <fieldset className={`m-0 min-w-0 space-y-4 border-0 p-0 ${step === 2 ? "" : "hidden"}`}>
      <legend className="sr-only">Kasa adı ve özet</legend>
      {!paired && (
        <>
          <Field label="Bu kasanın adı" hint="Birden fazla kasa varsa ayırt etmek için (ör. Kasa 1, Bar kasa)">
            <Input name="deviceName" defaultValue="Kasa 1" minLength={2} maxLength={40} aria-invalid={errors.deviceName ? true : undefined} aria-describedby={errors.deviceName ? "setup-device-error" : undefined} />
          </Field>
          {errors.deviceName && <p id="setup-device-error" role="alert" className="text-sm text-bad">{errors.deviceName}</p>}
        </>
      )}
      <dl className="divide-y divide-line rounded-xl border border-line bg-surface text-sm">
        <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted">Kullanacak kişi</dt><dd className="font-medium">{summary.name}</dd></div>
        <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted">Kasa</dt><dd className="font-medium">{summary.deviceName}</dd></div>
        <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted">PIN</dt><dd className="font-medium tabular">{summary.pin || "PIN yok (adına dokunarak giriş)"}</dd></div>
      </dl>
      <p className="text-sm text-muted">Kurulunca salon ve hızlı satış açılır. Yazıcıyı sonra Yönetim → Donanım’dan bağlayabilirsin.</p>
    </fieldset>

    {state.error && !pending && <p role="alert" className="rounded-xl border border-bad/30 bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}

    <div className="flex items-center gap-2">
      {step === 2 && <Button type="button" variant="secondary" size="lg" disabled={pending} onClick={() => { setErrors({}); setStep(1); }} className="min-h-14"><ChevronLeft aria-hidden className="size-4" />Geri</Button>}
      <Button type="submit" disabled={pending} size="lg" className="min-h-14 flex-1">{pending ? "Kuruluyor…" : step === 1 ? "Devam" : "Kasayı aç"}</Button>
    </div>
    <div className="text-center text-sm">
      <Link href="/yonetim/personel" className={`inline-flex min-h-11 items-center px-2 text-brand underline ${focus}`}>Mevcut personelin PIN’ini değiştir</Link>
    </div>
  </form>;
}
