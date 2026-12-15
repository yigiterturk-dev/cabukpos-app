import { test } from "node:test";
import assert from "node:assert/strict";
import { PAY_METHODS, SELECTABLE_METHODS, settle } from "@/lib/core/payment";
import { summarizeShift } from "@/lib/core/shift";

test("veresiye ödemesi satışı kapatır, para üstü yok", () => {
  const s = settle(10_000, [{ method: "veresiye", amount: 10_000 }]);
  assert.ok(s.ok);
  if (s.ok) { assert.equal(s.paid, 10_000); assert.equal(s.change, 0); }
});

test("veresiye iade yöntemi olarak sunulmaz; etiketi var", () => {
  assert.equal(PAY_METHODS.find((m) => m.value === "veresiye")?.label, "Veresiye");
  assert.equal(SELECTABLE_METHODS.some((m) => m.value === "veresiye"), false);
});

test("vardiya: veresiye ciroya girer, beklenen nakdi değiştirmez", () => {
  const s = summarizeShift(50_000, [{ total: 10_000, refund: false, payments: [{ method: "veresiye", amount: 10_000 }], change: 0, discount: 0, vat: [] }] as never);
  assert.equal(s.byMethod.veresiye, 10_000);
  assert.equal(s.expectedCash, 50_000);
  assert.equal(s.gross, 10_000);
});
