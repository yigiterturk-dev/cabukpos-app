import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFeedback } from "@/lib/core/feedback";

test("müşteri puanı: 1–5 kabul, not kırpılır", () => {
  assert.deepEqual(parseFeedback(5, "  Çok   iyi  "), { ok: true, value: { rating: 5, note: "Çok iyi" } });
  assert.deepEqual(parseFeedback("3", ""), { ok: true, value: { rating: 3, note: null } });
});

test("müşteri puanı: aralık dışı ve uzun not reddedilir", () => {
  assert.equal(parseFeedback(0, "").ok, false);
  assert.equal(parseFeedback(6, "").ok, false);
  assert.equal(parseFeedback(2.5, "").ok, false);
  assert.equal(parseFeedback(4, "x".repeat(501)).ok, false);
});
