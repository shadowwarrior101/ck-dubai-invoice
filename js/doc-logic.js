// Numbering, money, weights and dates: everything on a document that is worked
// out rather than typed. Loaded as a plain <script> and by the node tests.
(function (root) {
  const PREFIX = { invoice: "CKFZCO/", proforma: "CKFZCO/PI/", quotation: "CKFZCO/QT/", purchase: "CKFZCO/PO/" };
  // Invoices issued by hand before this site existed: carry on after them.
  const FIRST_SEQ = { "invoice|26-27": 2 };
  const BY_DATE = ["proforma", "purchase"];

  function num(s) { return parseFloat(String(s == null ? "" : s).replace(/,/g, "")) || 0; }
  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function money(n) {
    return round2(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  // Up to 3 decimals, no trailing zeros, thousands separated.
  function qty(n) { return (Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 3 }); }

  // ── Numbering ──
  // The year label changes each January: any date in 2026 -> "26-27".
  function yearLabel(isoDate) {
    const m = String(isoDate || "").match(/^(\d{4})-\d{2}-\d{2}$/);
    if (!m) return "";
    return String(+m[1]).slice(-2) + "-" + String(+m[1] + 1).slice(-2);
  }
  // lastUsed: highest sequence already recorded in this series and year.
  function nextNumber(series, year, lastUsed) {
    const seq = Math.max((lastUsed || 0) + 1, FIRST_SEQ[series + "|" + year] || 1);
    return PREFIX[series] + String(seq).padStart(3, "0") + "/" + year;
  }

  // Proformas and purchase orders are numbered by date:
  // 21 Nov 2026 -> CKFZCO/PO/1121/26-27.
  // A second one that day gets 1121-2. used: numbers already recorded.
  function dateNumber(series, isoDate, used) {
    const year = yearLabel(isoDate);
    if (!year) return "";
    const day = isoDate.slice(5, 7) + isoDate.slice(8, 10);
    for (let n = 1; ; n++) {
      const no = PREFIX[series] + day + (n > 1 ? "-" + n : "") + "/" + year;
      if (!used.includes(no)) return no;
    }
  }

  // ── Lines ──
  // Goods row {qty, rate, unit, …} or charge row {charge:true, rate, amount}.
  // A charge with a rate is per unit of goods quantity (freight $20/MT x 78);
  // otherwise its amount is a lump sum.
  function isCharge(r) { return !!(r && r.charge); }
  function goodsQty(rows) { return rows.reduce((s, r) => s + (isCharge(r) ? 0 : num(r.qty)), 0); }
  function lineAmount(r, rows) {
    if (!isCharge(r)) return round2(num(r.qty) * num(r.rate));
    return round2(num(r.rate) > 0 ? num(r.rate) * goodsQty(rows) : num(r.amount));
  }
  function linesTotal(rows) { return round2(rows.reduce((s, r) => s + lineAmount(r, rows), 0)); }
  function unitName(u) { return String(u || "").trim().toUpperCase() || "METRIC TONNES"; }
  function rateUnit(u) {
    const n = unitName(u);
    return /^(MT|MTS|TONS?|TONNES?|METRIC TON(NE)?S?)$/.test(n) ? "MT" : n;
  }
  // [["84", "METRIC TONNES"]]; one entry per unit, never adding tonnes to bags.
  function qtyTotals(rows) {
    const t = new Map();
    rows.filter(r => !isCharge(r)).forEach(r => t.set(unitName(r.unit), (t.get(unitName(r.unit)) || 0) + num(r.qty)));
    return [...t].map(([u, q]) => [qty(q), u]);
  }
  // Goods weight in kg, or null when a row isn't sold by weight.
  function goodsKg(rows) {
    let kg = 0;
    for (const r of rows) {
      if (isCharge(r)) continue;
      const u = rateUnit(r.unit);
      if (u === "MT") kg += num(r.qty) * 1000;
      else if (/^KGS?$/.test(u)) kg += num(r.qty);
      else return null;
    }
    return round2(kg);
  }

  // ── AED total: null when it can't be worked out (or the invoice is in AED) ──
  function aedTotal(total, currency, rate) {
    const r = num(rate);
    return currency === "AED" || r <= 0 ? null : round2(total * r);
  }

  // ── Packing list row {bagKg, bags, gross} ──
  function packNet(p) { return round2(num(p.bagKg) * num(p.bags)); }
  function packTotals(rows) {
    return rows.reduce((t, p) => ({
      bags: t.bags + num(p.bags), net: round2(t.net + packNet(p)), gross: round2(t.gross + num(p.gross)),
    }), { bags: 0, net: 0, gross: 0 });
  }

  // ── Dates ──
  const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST",
    "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
  // "2026-11-25" -> "25TH NOVEMBER, 2026"
  function longDate(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    const d = +m[3];
    const sfx = d >= 11 && d <= 13 ? "TH" : ({ 1: "ST", 2: "ND", 3: "RD" })[d % 10] || "TH";
    return String(d).padStart(2, "0") + sfx + " " + MONTHS[+m[2] - 1] + ", " + m[1];
  }
  // "30 DAYS, UNTIL 25TH DECEMBER, 2026"; "" unless days is whole, 1 to 999.
  function validityText(days, iso) {
    const s = String(days == null ? "" : days).trim();
    if (!/^\d{1,3}$/.test(s) || +s < 1) return "";
    const text = +s + (+s === 1 ? " DAY" : " DAYS");
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return text;
    return text + ", UNTIL " + longDate(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + +s)).toISOString().slice(0, 10));
  }

  const api = { PREFIX, num, round2, money, qty, yearLabel, nextNumber, dateNumber, BY_DATE, isCharge, goodsQty, lineAmount,
    linesTotal, unitName, rateUnit, qtyTotals, goodsKg, aedTotal, packNet, packTotals, longDate, validityText };
  root.Logic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
