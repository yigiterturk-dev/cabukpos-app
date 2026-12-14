// tests/draft.test.ts — garson taslağı: adet birleştirme, azaltma, tek seferde gönderim; birleşen masada mutfağa çift gitmeme.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDraft, draftCount, draftEvents, draftTotal, stepDraft, type DraftLine } from "@/lib/core/draft";
import { foldTabs, mergeableLines, type TabEv, type TabEvent } from "@/lib/core/tab";

const line = (lineId: string, productId: string, o: Partial<DraftLine> = {}): DraftLine =>
  ({ lineId, productId, name: productId, unitPrice: 5000, vatRate: 10, options: [], note: null, stationId: "bar", qty: 1, ...o });
let n = 0;
const fold = (evs: [string, TabEv][]) => foldTabs(evs.map(([tabId, ev]): TabEvent => ({ id: `e${++n}`, tabId, tableId: tabId, at: new Date(1e12 + n).toISOString(), staffId: "g", approvedBy: null, seq: null, ev })));

test("aynı ürün tek satırda toplanır, farklı not/seçenek ayrı kalır; 0'a inen satır silinir", () => {
  let d = addDraft(addDraft([], line("a", "cay")), line("b", "cay"));
  assert.deepEqual(d.map((l) => [l.lineId, l.qty]), [["a", 2]]);
  d = addDraft(d, line("c", "cay", { note: "açık" }));
  d = addDraft(d, line("d", "cay", { options: [{ id: "o1", name: "Büyük", delta: 0 }] }));
  assert.equal(d.length, 3);
  assert.equal(draftCount(d), 4);
  assert.equal(draftTotal(d), 20_000);
  assert.deepEqual(stepDraft(d, "c", -1).map((l) => l.lineId), ["a", "d"]);
});

test("gönderim: boş masayı açar, adetli satır ekler, istasyon başına bilet; bekleyen kasa satırı da gider", () => {
  let k = 0;
  const id = () => `k${++k}`;
  assert.deepEqual(draftEvents([], [], false, id), []);
  const evs = draftEvents([line("a", "cay", { qty: 3 }), line("b", "tost", { stationId: "mutfak" })], [], false, id);
  const t = fold(evs.map((e) => ["t1", e])).get("t1")!;
  assert.equal(t.total, 20_000);
  assert.equal(t.tickets.length, 2);
  assert.ok(t.lines.every((l) => l.sent));
  assert.equal(t.lines[0].qtyMilli, 3000);
  assert.deepEqual(draftEvents([], [{ lineId: "x", stationId: null }], true, id).map((e) => e.type), ["send"]);
});

test("birleştirme: mutfağa gitmiş satır hedefte de gönderilmiş kalır", () => {
  const src = fold(draftEvents([line("a", "cay")], [], false, () => "k").map((e) => ["s", e])).get("s")!;
  const t = fold([["h", { type: "open", guests: 0 }], ["h", { type: "merge", fromTabId: "s", lines: mergeableLines(src) }]]).get("h")!;
  assert.equal(t.lines[0].sent, true);
});
