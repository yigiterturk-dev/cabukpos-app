/* eslint-disable @next/next/no-img-element */
"use client";
// Toplu ürün fotoğrafı: dosya adı ürün adıyla eşleşenleri otomatik bağlar, eşleşmeyenleri elle seçtirir.
// Fotoğraflar tarayıcıda küçültülür ve tek tek sunucuya yazılır (gövde sınırına takılmaz).
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, X } from "lucide-react";
import { saveProductPhoto } from "@/lib/admin/catalog-actions";
import { Button, Field } from "@/components/ui";
import { photoToDataUrl } from "./photo-client";

type Item = { key: string; fileName: string; preview: string | null; productId: string; problem: string | null };
const norm = (s: string) => s.toLocaleLowerCase("tr").replace(/\.[a-z0-9]+$/i, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const focus = "outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60";

export function BulkPhotoForm({ products }: { products: { id: string; name: string }[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [reading, setReading] = useState(false);
  const [upload, setUpload] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const byName = new Map(products.map((p) => [norm(p.name), p]));
  const nameOf = new Map(products.map((p) => [p.id, p.name]));
  const matched = items.filter((i) => i.productId && i.preview);
  const missing = items.filter((i) => !i.productId);

  const pick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setReading(true);
    setError(null);
    setResult(null);
    const next: Item[] = [];
    for (const file of Array.from(files).slice(0, 100)) {
      const key = `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`;
      try {
        const preview = await photoToDataUrl(file);
        next.push({ key, fileName: file.name, preview, productId: byName.get(norm(file.name))?.id ?? "", problem: null });
      } catch (e) {
        next.push({ key, fileName: file.name, preview: null, productId: "", problem: e instanceof Error ? e.message : "Fotoğraf okunamadı." });
      }
    }
    // Aynı ürüne iki dosya düşerse sonrakini uyar (üzerine yazmasın).
    const seen = new Set<string>();
    for (const item of next) {
      if (item.productId && seen.has(item.productId)) item.problem = "Aynı ürün için ikinci dosya; bunu atlayın.";
      if (item.productId) seen.add(item.productId);
    }
    setItems((old) => [...old, ...next].slice(0, 100));
    setReading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const uploadAll = async () => {
    const list = matched.filter((i) => !i.problem);
    if (list.length === 0) return;
    setError(null);
    setResult(null);
    setUpload({ done: 0, total: list.length });
    let ok = 0;
    for (const item of list) {
      try {
        const r = await saveProductPhoto(item.productId, item.preview!);
        if (!r.ok) throw new Error(r.error);
        ok += 1;
      } catch (e) {
        setError(`${item.fileName}: ${e instanceof Error ? e.message : "yüklenemedi"}`);
        break;
      }
      setUpload((u) => (u ? { ...u, done: u.done + 1 } : u));
    }
    setUpload(null);
    if (ok > 0) {
      setResult(`${ok} fotoğraf yüklendi. Menüde görünür.`);
      setItems((old) => old.filter((i) => !list.some((x) => x.key === i.key)));
      router.refresh();
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">Birden çok fotoğraf seç. Dosya adı ürün adıyla aynıysa (ör. <span className="font-medium text-ink">adana-kebap.jpg</span>) kendiliğinden eşleşir. Her fotoğraf 1200 piksele küçültülür.</p>
      <Field label="Fotoğraflar" hint="En fazla 100 dosya · JPEG, PNG ya da WebP">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={reading || upload !== null} onChange={(e) => void pick(e.target.files)} className="block w-full text-sm text-ink-2 file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:text-sm file:font-medium file:text-ink hover:file:bg-surface-2" />
      </Field>
      {reading && <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted"><Loader2 aria-hidden className="size-4 animate-spin" />Fotoğraflar hazırlanıyor…</p>}

      {items.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {items.map((item) => (
            <li key={item.key} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              {item.preview ? <img src={item.preview} alt="" className="size-14 shrink-0 rounded-lg border border-line object-cover" /> : <span className="grid size-14 shrink-0 place-items-center rounded-lg border border-line bg-surface-2 text-xs text-muted">yok</span>}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" title={item.fileName}>{item.fileName}</p>
                {item.problem ? <p className="text-xs text-bad">{item.problem}</p> : item.productId ? <p className="truncate text-xs text-ok">→ {nameOf.get(item.productId)}</p> : <p className="text-xs text-warn">Ürün eşleşmedi; aşağıdan seç.</p>}
                {!item.productId && (
                  <select aria-label={`${item.fileName} için ürün`} value={item.productId} onChange={(e) => setItems((old) => old.map((x) => x.key === item.key ? { ...x, productId: e.target.value, problem: null } : x))} className={`mt-1 min-h-10 w-full max-w-xs rounded-lg border border-line bg-surface px-2 text-sm outline-none focus-visible:ring-4 focus-visible:ring-brand-ring/60`}>
                    <option value="">Ürün seç…</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                )}
              </div>
              <button type="button" onClick={() => setItems((old) => old.filter((x) => x.key !== item.key))} className={`press grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-3 hover:text-ink ${focus}`} aria-label={`${item.fileName} dosyasını listeden çıkar`}><X aria-hidden className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}

      {error && <p role="alert" aria-live="assertive" className="rounded-xl border border-bad/30 bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
      {result && <p role="status" aria-live="polite" className="rounded-xl border border-ok/30 bg-ok-soft px-3 py-2 text-sm text-ok">{result}</p>}
      {upload && <p role="status" aria-live="polite" className="text-sm text-muted">Yükleniyor… {upload.done}/{upload.total}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={() => void uploadAll()} disabled={upload !== null || matched.filter((i) => !i.problem).length === 0} className="min-h-12">
          <ImagePlus aria-hidden className="size-4" />{upload ? "Yükleniyor…" : `Eşleşenleri yükle (${matched.filter((i) => !i.problem).length})`}
        </Button>
        {missing.length > 0 && <span className="text-sm text-warn">{missing.length} dosya eşleşmedi</span>}
        {items.length > 0 && <Button type="button" variant="ghost" className="min-h-12" onClick={() => { setItems([]); setError(null); setResult(null); }} disabled={upload !== null}>Listeyi temizle</Button>}
      </div>
    </div>
  );
}
