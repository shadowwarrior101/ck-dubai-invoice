const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../js/doc-logic.js");

test("year label changes in January, not April", () => {
  assert.equal(L.yearLabel("2026-01-09"), "26-27");
  assert.equal(L.yearLabel("2026-12-31"), "26-27");
  assert.equal(L.yearLabel("2027-01-01"), "27-28");
  assert.equal(L.yearLabel("2099-05-01"), "99-00");
  assert.equal(L.yearLabel(""), "");
});
test("numbers continue after the ones issued by hand, then restart each year", () => {
  assert.equal(L.nextNumber("invoice", "26-27", 0), "CKFZCO/002/26-27");
  assert.equal(L.nextNumber("invoice", "26-27", 2), "CKFZCO/003/26-27");
  assert.equal(L.nextNumber("proforma", "26-27", 0), "CKFZCO/PI/1126/26-27");
  assert.equal(L.nextNumber("proforma", "27-28", 0), "CKFZCO/PI/001/27-28");
  assert.equal(L.nextNumber("quotation", "26-27", 0), "CKFZCO/QT/001/26-27");
});
test("commercial invoice example: 44 MT at $550, AED at 3.6725", () => {
  const rows = [{ qty: "44", rate: "550", unit: "MT" }];
  assert.equal(L.linesTotal(rows), 24200);
  assert.equal(L.money(L.aedTotal(24200, "USD", "3.6725")), "88,874.50");
  assert.equal(L.aedTotal(24200, "AED", "3.6725"), null);
  assert.equal(L.aedTotal(24200, "USD", ""), null);
});
test("proforma example: 84 MT at $4,300 plus $200 ACID charges", () => {
  const rows = [{ qty: 84, rate: 4300, unit: "METRIC TONNES" }, { charge: true, desc: "ACID CHARGES", amount: "200" }];
  assert.equal(L.linesTotal(rows), 361400);
  assert.equal(L.money(361400), "361,400.00");
  assert.deepEqual(L.qtyTotals(rows), [["84", "METRIC TONNES"]]);
  assert.equal(L.goodsKg(rows), 84000);
});
test("a per-MT charge uses the goods quantity", () => {
  const rows = [{ qty: 78, rate: 290 }, { charge: true, rate: 20, amount: 5 }];
  assert.equal(L.lineAmount(rows[1], rows), 1560);
  assert.equal(L.linesTotal(rows), 24180);
});
test("packing list example: 53 x 800 kg and 64 x 25 kg", () => {
  assert.deepEqual(L.packTotals([
    { bagKg: 800, bags: 53, gross: "42,650" }, { bagKg: 25, bags: 64, gross: "1631.6" },
  ]), { bags: 117, net: 44000, gross: 44281.6 });
});
test("units", () => {
  assert.equal(L.rateUnit("metric tonnes"), "MT");
  assert.equal(L.rateUnit("bags"), "BAGS");
  assert.equal(L.goodsKg([{ qty: 5, unit: "BAGS" }]), null);
  assert.deepEqual(L.qtyTotals([{ qty: .1, unit: "MT" }, { qty: .2, unit: "MT" }, { qty: 3, unit: "BAGS" }]), [["0.3", "MT"], ["3", "BAGS"]]);
});
test("purchase orders are numbered by date", () => {
  assert.equal(L.purchaseNumber("2026-11-21", []), "CKFZCO/PO/1121/26-27");
  assert.equal(L.purchaseNumber("2026-11-21", ["CKFZCO/PO/1121/26-27", "CKFZCO/PO/1121-2/26-27"]), "CKFZCO/PO/1121-3/26-27");
  assert.equal(L.purchaseNumber("2027-01-05", ["CKFZCO/PO/0105/26-27"]), "CKFZCO/PO/0105/27-28");
  assert.equal(L.purchaseNumber("", []), "");
});
test("dates and validity", () => {
  assert.equal(L.longDate("2026-01-09"), "09TH JANUARY, 2026");
  assert.equal(L.longDate("2026-03-22"), "22ND MARCH, 2026");
  assert.equal(L.longDate("2026-03-11"), "11TH MARCH, 2026");
  assert.equal(L.longDate("2026-03-31"), "31ST MARCH, 2026");
  assert.equal(L.validityText("30", "2026-11-25"), "30 DAYS, UNTIL 25TH DECEMBER, 2026");
  assert.equal(L.validityText("1.5", "2026-11-25"), "");
  assert.equal(L.validityText("0", "2026-11-25"), "");
});
