// Builds the printable documents. Pure functions: form data in, HTML out.
// d = form data (see formData() in app.js), s = private settings from the
// database ({banks, stamp}), opts = {seal, print, preview, gmailUrl}.
(function (root) {
  const L = root.Logic;
  const CO = "CARBON KING FZCO";
  const ADDRESS = "DSO IFZA, IFZA Properties, Dubai Silicon Oasis, Dubai, UAE";
  const LICENSE = "License number 51006";
  const SYM = { USD: "$", AED: "DHS", EUR: "€", GBP: "£" };

  const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const tx = s => esc(String(s == null ? "" : s).trim());   // printed as typed
  const nl = s => tx(s).replace(/\n/g, "<br>");
  // "METRIC TONNES" -> "Metric tonnes"
  const low = s => { s = String(s || "").toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
  // "2026-11-25" -> "25 November 2026"
  const day = iso => { const m = L.longDate(iso).match(/^0?(\d+)\D\D (\w+), (\d+)$/); return m ? `${m[1]} ${low(m[2])} ${m[3]}` : ""; };
  const cash = (n, cur) => (SYM[cur] || cur) + " " + L.money(n);

  const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#4a4a4a;color:#111;font-family:Archivo,"Helvetica Neue",Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{position:fixed;top:0;left:0;right:0;height:52px;z-index:9;background:#111;border-bottom:3px solid #FDAD00;display:flex;align-items:center;justify-content:space-between;padding:0 20px;color:#fff;font-size:13px;font-weight:700}
.tb-actions{display:flex;gap:8px}
.tb-btn{font:600 12px Arial,sans-serif;border:1px solid #FDAD00;color:#FDAD00;background:none;padding:8px 16px;border-radius:99px;cursor:pointer;text-decoration:none}
.tb-btn.primary{background:#FDAD00;color:#111}
.stage{padding:76px 16px 40px;display:flex;flex-direction:column;align-items:center;gap:24px}
.stage.bare{padding:20px 16px}
.sheet{width:210mm;min-height:297mm;background:#fff;position:relative;overflow:clip}
.sheet,.strip{--strip:linear-gradient(90deg,#FDAD00 0 55mm,#111 55mm)}
.sheet::after,.strip{content:"";position:absolute;left:0;right:0;bottom:0;height:4.2mm;background:var(--strip)}
.strip{display:none}
.pg{width:100%;border-collapse:collapse}.pg>*>tr>td{padding:0}
.edge{height:11mm}.edge.b{height:9mm}
.band{position:relative;margin-top:-11mm;height:40mm;background:#111;color:#fff;padding:10.6mm 12.7mm 0;font-size:12px;line-height:1.5}
.band>div{position:relative}.band .wm svg{width:92.6mm;height:auto;display:block;margin-bottom:3.4mm}
.grains{position:absolute;left:0;top:0;width:210mm;height:auto;display:block}
.fit,.flow{--m:calc(12.7mm / var(--z,1));position:relative;padding:6.4mm var(--m) 0;font-size:13px;line-height:1.45}
.fit.one{display:flex;flex-direction:column}.fit.one>*{flex:none}.fit.one>.foot{margin-top:auto}
h1{font-size:46px;line-height:1.05;font-weight:800;font-stretch:118%;letter-spacing:-.02em}
.lab{font-size:12px;color:#5A5A5A}
.ids{display:flex;gap:28px;margin-top:10px;font-size:15px;font-weight:700}
.ids .lab{font-weight:400;margin-bottom:3px}.ids .v{padding:4px 0}.ids .no{background:#FDAD00;padding:4px 12px}
.info{margin-top:22px;display:flex;gap:40px;align-items:flex-start}
.who{flex:0 0 262px;min-width:0;display:flex;flex-direction:column;gap:16px;overflow-wrap:anywhere}
.nm{font-size:17px;line-height:1.3;font-weight:700;margin:2px 0 4px}
.facts{flex:1;min-width:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px}
.facts>div{border-top:2px solid #111;padding-top:6px;font-weight:600;overflow-wrap:anywhere}
.facts .lab{font-weight:400}.facts .long{grid-column:span 2}
.items{width:100%;border-collapse:collapse;margin-top:22px}
.items th{background:#111;color:#fff;font-size:12px;font-weight:600;padding:9px 8px;text-align:left;vertical-align:bottom}
.items td{padding:11px 8px;vertical-align:top;border-bottom:1px solid #C9C9C9}
.items tbody tr:last-child td{border-bottom:2px solid #111;padding-bottom:16px}
.items tr{break-inside:avoid}.items .r{text-align:right;white-space:nowrap}
.items .desc{overflow-wrap:anywhere}.items .amt,.items b{font-weight:700}
.items small{display:block;margin-top:3px;font-size:12px;color:#5A5A5A}
.sum{display:flex;align-items:flex-start;margin-top:18px;break-inside:avoid}
.notes{flex:1;min-width:0;padding:14px 24px 0 0;display:flex;flex-direction:column;gap:6px;overflow-wrap:anywhere}
.notes b{font-weight:600}.notes i{font-style:normal;color:#5A5A5A}
.total{flex:0 0 auto;min-width:290px;max-width:62%;margin-right:calc(-1 * var(--m));background:#FDAD00;padding:14px var(--m) 16px 22px;text-align:right;font-size:13px;font-weight:600}
.total .big{font-size:32px;line-height:1.15;font-weight:800;letter-spacing:-.02em;white-space:nowrap}
.total .alt{margin-top:8px;padding-top:8px;border-top:1px solid #111;font-size:15px;font-weight:700;white-space:nowrap}
.total .rate{font-size:12px;font-weight:400}
.banks{margin-top:22px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:32px;break-inside:avoid;font-size:12px;line-height:1.6}
.banks h2{font-size:15px;line-height:1.4;font-weight:700;border-bottom:2px solid #FDAD00;padding-bottom:5px;margin-bottom:7px}
.banks .row{display:flex;justify-content:space-between;gap:10px}.banks .row span{color:#5A5A5A;flex:none}.banks .row b{font-weight:600;text-align:right;overflow-wrap:anywhere;min-width:0}
.foot{break-inside:avoid;padding-top:14px;display:flex;gap:40px;align-items:flex-end}
.fine{flex:1;font-size:12px;display:flex;flex-direction:column;gap:10px}.fine b{font-size:13px}.fine ul{padding-left:4mm}
.sign{flex:0 0 230px;text-align:right;font-size:12px}.sign b{font-size:13px;display:block}
.stamp{height:27mm;display:block;width:auto;margin-left:auto}.stamp.blank{height:22mm}
.sign div.cap{border-top:1px solid #111;padding-top:6px;margin-top:2px}
.flow{padding-top:19mm;padding-right:21mm;font-size:15px;line-height:1.65}
.flow .ref{display:flex;gap:48px;font-size:13px;font-weight:700}.flow .ref .lab{font-weight:400}
.flow .to{margin:22px 0}.flow h1{font-size:26px;line-height:1.2;font-stretch:112%;letter-spacing:0;margin-bottom:20px;overflow-wrap:anywhere}
.flow .body p,.flow .body div{margin-bottom:16px}.flow .body ul,.flow .body ol{padding-left:6mm;margin-bottom:16px}
.flow .end{break-inside:avoid;margin-top:26px;font-size:13px}.flow .sign{width:230px;text-align:left;margin-top:10px}.flow .stamp{margin-left:0}
@media print{html,body{background:#fff}.toolbar{display:none}.stage,.stage.bare{display:block;padding:0}
.sheet{min-height:0;break-after:page}.sheet:last-child{break-after:auto}
.sheet::after{display:none}.strip{display:block;position:fixed}
@page{size:A4;margin:0}}`;

  // Shrinks a sheet that is slightly too long for one A4 page; one that fits is
  // stretched so the signature sits at the foot of the page. Below 62% the text
  // would be too small to read, so the document runs onto further pages instead
  // (table headings repeat, rows are not split). --z keeps the side margins and
  // the orange block's bleed the same size at any zoom.
  const FIT = `<script>function fit(){var room=(297-11-9-29)*96/25.4*0.985;
document.querySelectorAll(".fit").forEach(function(f){function zoom(z){f.style.zoom=z;f.style.setProperty("--z",z);return f.getBoundingClientRect().height}
f.classList.remove("one");f.style.minHeight="";var z=1,h=zoom(1);if(!h)return;
if(h>room){var lo=0.62,hi=1;if(zoom(lo)>room){zoom(0.9);return}
for(var i=0;i<8;i++){z=(lo+hi)/2;if(zoom(z)>room)hi=z;else lo=z}zoom(z=lo)}
f.classList.add("one");f.style.minHeight=room/z+"px"})}
addEventListener("load",fit);addEventListener("beforeprint",fit);document.fonts&&document.fonts.ready.then(fit);fit();<\/script>`;
  const PRINT = `<script>addEventListener("load",function(){var go=function(){setTimeout(function(){fit();print()},400)};
document.fonts?Promise.race([document.fonts.ready,new Promise(function(r){setTimeout(r,3000)})]).then(go):go()});<\/script>`;

  function band() {
    return `<div class="band">${root.GRANULES || ""}<div class="wm">${root.WORDMARK}</div><div>${ADDRESS}<br>${LICENSE}</div></div>`;
  }
  function sheet(inner, cls = "fit") {
    return `<div class="sheet"><table class="pg"><thead><tr><td><div class="edge"></div></td></tr></thead>`
      + `<tfoot><tr><td><div class="edge b"></div></td></tr></tfoot><tbody><tr><td>${band()}<div class="${cls}">${inner}</div></td></tr></tbody></table></div>`;
  }
  function page(title, sheets, o) {
    // window.print() uses the page title as the suggested PDF file name.
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title.replace(/[\/\\:*?"<>|]+/g, "-"))}</title>`
      + `<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..800&display=swap" rel="stylesheet">`
      + `<style>${CSS}</style></head><body>`
      + (o.preview ? "" : `<div class="toolbar"><span>${CO}</span><div class="tb-actions">`
        + (o.gmailUrl ? `<a class="tb-btn" href="${esc(o.gmailUrl)}" target="_blank" rel="noopener">✉ Open Gmail draft</a>` : "")
        + `<button class="tb-btn primary" onclick="print()">Print / Save PDF</button></div></div>`)
      + `<div class="stage${o.preview ? " bare" : ""}">${sheets.join("")}</div><div class="strip"></div>${FIT}${o.print ? PRINT : ""}</body></html>`;
  }
  // The image, or a blank space of the same height for stamping by hand.
  function stamp(s, o) {
    return o.seal && s.stamp ? `<img class="stamp" src="${esc(s.stamp)}" alt="">` : `<div class="stamp blank"></div>`;
  }
  const sign = (s, o) => `<div class="sign"><b>For Carbon King FZCO</b>${stamp(s, o)}<div class="cap">Stamp and authorised signature</div></div>`;
  function foot(s, o, terms, fine) {
    const list = String(terms || "").split("\n").map(t => t.replace(/^[\s•*-]+/, "").trim()).filter(Boolean);
    return `<div class="foot"><div class="fine">`
      + (list.length ? `<div><b>Terms and conditions</b><ul>${list.map(t => `<li>${esc(t)}</li>`).join("")}</ul></div>` : "")
      + (fine ? `<div>${fine}</div>` : "") + `</div>${sign(s, o)}</div>`;
  }
  const DECLARE = "We declare that the above information is true and correct to the best of our knowledge. E.&nbsp;&amp;&nbsp;O.E.";
  const heading = (title, numLabel, no, dateLabel, date) => `<h1>${title}</h1><div class="ids"><div><div class="lab">${numLabel}</div><div class="no">${tx(no)}</div></div>`
    + `<div><div class="lab">${dateLabel}</div><div class="v">${date}</div></div></div>`;
  // [[label, printed value]]: only filled ones print; long values take the full width.
  const facts = list => `<div class="facts">${list.filter(x => x[1]).map(([k, v]) => `<div${v.length > 60 ? ' class="long"' : ""}><div class="lab">${k}</div>${v}</div>`).join("")}</div>`;
  const block = (label, name, rest) => `<div><div class="lab">${label}</div>${name ? `<div class="nm">${name}</div>` : ""}${rest}</div>`;
  const note = (k, v) => v ? `<div><i>${k}:</i> <b>${v}</b></div>` : "";

  // ── The other party + document details ──
  function parties(kind, d) {
    const dated = (no, iso) => tx(no) + (no && iso ? ", dated " + iso.split("-").reverse().join("/") : "");
    const po = kind === "purchase", egypt = d.egypt && !po;
    const rest = [nl(d.buyerAddr), tx(d.buyerCountry)];
    if (po && d.buyerLicense.trim()) rest.push(`License number ${tx(d.buyerLicense)}`);
    if (d.buyerAttn.trim()) rest.push(`Attn: ${tx(d.buyerAttn)}`);
    if (d.buyerPhone.trim()) rest.push(`Tel: ${nl(d.buyerPhone)}`);
    if (d.buyerEmail.trim()) rest.push(`Email: ${tx(d.buyerEmail)}`);
    if (d.agent.trim()) rest.push(`Agent: ${tx(d.agent)}`);
    if (d.buyerTax.trim()) rest.push(`${tx(d.taxLabel)}: ${tx(d.buyerTax)}`);
    // On a purchase order the other party sells to us: they are the exporter.
    const who = [block(po ? "Exporter" : kind === "quotation" ? "Quotation for" : "Bill to", tx(d.buyerName), rest.filter(Boolean).join("<br>"))];
    if (po) who.push(block("Bill to", "Carbon King FZCO", ADDRESS + "<br>" + LICENSE));
    if (!po && d.consigneeType === "order") who.push(block("Consignee", "", "<b>To the order</b>"));
    if (!po && d.consigneeType === "named" && d.consignee.trim()) who.push(block("Consignee", "", nl(d.consignee)));
    if (!po && d.notify.trim()) who.push(block("Notify party", "", nl(d.notify)));
    const valid = L.validityText(d.validDays, d.invDate).split(", UNTIL "), until = valid[1] && L.longDate(d.invDate)
      && new Date(Date.parse(d.invDate) + +d.validDays * 864e5).toISOString().slice(0, 10);
    return `<div class="info"><div class="who">${who.join("")}</div>` + facts([
      ["Valid until", kind === "invoice" || po ? "" : until ? `${day(until)} (${valid[0].toLowerCase()})` : valid[0].toLowerCase()],
      ["Purchase order", po ? "" : dated(d.poNo, d.poDate)],
      ["Contract", dated(d.ctNo, d.ctDate)],
      ["Proforma invoice", kind === "proforma" || po ? "" : dated(d.piNo, d.piDate)],
      ["LC number", dated(d.lcNo, d.lcDate)],
      ["LC issuing bank", tx(d.lcBank)],
      ["Foreign exporter country", egypt ? tx(d.exporterCountry) : ""],
      ["Country of origin", tx(d.coo)],
      ["Container", tx(d.ctType)],
      [po ? "Delivery terms" : "Inco terms", tx(d.inco)],
      ["Payment terms", tx(d.payTerms)],
      ["Port of loading", tx(d.polText)],
      ["Port of discharge", tx(d.podText)],
      ["Egyptian NAFEZA ACID no.", egypt ? tx(d.acidNo) || "&nbsp;" : ""],   // printed blank while pending
    ]) + `</div>`;
  }
  // First line bold, the rest small.
  function desc(t) {
    const [first, ...more] = tx(t).split("\n");
    return `<b>${first}</b>${more.length ? `<small>${more.join("<br>")}</small>` : ""}`;
  }
  const th = cols => `<thead><tr>${cols.map(([t, w, r]) => `<th${r ? ' class="r"' : ""} style="width:${w}%">${t}</th>`).join("")}</tr></thead>`;

  // ── Goods, charges and totals ──
  function goodsTable(kind, d) {
    const cur = d.currency, rows = d.goodsRows, total = L.linesTotal(rows);
    const goods = rows.filter(r => !L.isCharge(r)), charges = rows.filter(L.isCharge);
    const units = [...new Set(goods.map(r => L.rateUnit(r.unit)))], one = units.length === 1;
    const line = (label, qty, unit, amount) => `<tr><td></td><td colspan="2">${label}</td><td class="r">${qty}</td><td colspan="2">${unit}</td><td class="r amt">${amount}</td></tr>`;
    let body = goods.map((r, i) => `<tr><td>${i + 1}</td><td class="desc">${desc(r.desc)}</td><td>${tx(r.hscode)}</td>`
      + `<td class="r">${L.qty(L.num(r.qty))}</td><td>${esc(low(L.unitName(r.unit)))}</td>`
      + `<td class="r">${cash(L.num(r.rate), cur)}${one ? "" : " / " + esc(L.rateUnit(r.unit))}</td><td class="r amt">${cash(L.lineAmount(r, rows), cur)}</td></tr>`).join("");
    if (goods.length > 1) {
      const q = L.qtyTotals(rows);
      body += line("<b>Total quantity</b>", `<b>${q.map(x => x[0]).join("<br>")}</b>`, `<b>${q.map(x => esc(low(x[1]))).join("<br>")}</b>`, "");
    }
    if (charges.length) body += line("<b>Subtotal</b>", "", "", cash(L.linesTotal(goods), cur));
    body += charges.map(r => line(`<b>${nl(r.desc)}</b>` + (L.num(r.rate) > 0 ? `<small>${cash(L.num(r.rate), cur)} x ${L.qty(L.goodsQty(rows))}</small>` : ""), "", "", cash(L.lineAmount(r, rows), cur))).join("");

    const po = kind === "purchase", quote = kind === "proforma" || kind === "quotation";
    const aed = po ? null : L.aedTotal(total, cur, d.exRate);
    const gross = tx(d.grossWt), net = tx(d.netWt), weigh = kind !== "invoice";
    const notes = `<div><i>In words:</i> ${inWords(total, cur)}</div>`
      + (quote && d.freightNote.trim() ? `<div><b>${nl(d.freightNote)}</b></div>` : "")
      + note("Packaging", nl(d.packaging))
      + (po ? note("Delivery schedule", nl(d.schedule)) : "")
      + (weigh ? note([gross && "Gross", net && "net"].filter(Boolean).join(" / ").replace(/^n/, "N") + " weight", (gross || net) && `${[gross, net].filter(Boolean).join(" / ")} ${esc(d.wtUnit)}`) + note("Production lead time", tx(d.leadTime)) : "")
      + (quote ? note("Ocean freight carrier", tx(d.ofCarrier)) + note("Freight rate", tx(d.ofRate)) + note("Transit time", tx(d.ofTransit)) : "")
      + note("Tolerance", tx(d.tolerance));
    return `<table class="items">${th([["No.", 5], ["Description", 33], ["HS code", 11], ["Qty", 7, 1], ["Unit", 14], ["Rate" + (one ? " / " + esc(units[0]) : ""), 13, 1], ["Amount", 17, 1]])}<tbody>${body}</tbody></table>`
      + `<div class="sum"><div class="notes">${notes}</div><div class="total">Total in ${esc(cur)}<div class="big">${cash(total, cur)}</div>`
      + (aed == null ? "" : `<div class="alt">Total in AED &nbsp;${cash(aed, "AED")}</div><div class="rate">Exchange rate ${SYM[cur]} 1 = DHS ${tx(d.exRate)}</div>`) + `</div></div>`;
  }
  function inWords(n, cur) { return low(root.amountInWords(n, cur)).replace(/^Us /, "US ").replace(/^Uae /, "UAE "); }
  function banks(d, s) {
    const list = (s.banks || []).filter(b => d.bankShow === "both" || d.bankShow === b.currency);
    if (!list.length) return "";
    return `<div class="banks">` + list.map(b =>
      `<div><h2>${esc(b.currency)} account</h2>${b.rows.map(([k, v]) => `<div class="row"><span>${tx(k)}</span><b>${tx(v)}</b></div>`).join("")}</div>`).join("") + `</div>`;
  }
  function packTable(d) {
    const rows = d.packRows, t = L.packTotals(rows);
    const kinds = [...new Set(rows.map(p => low(tx(p.pkg)) || "Bags"))];
    const kg = n => L.qty(n) + " kg";
    return `<table class="items">${th([["No.", 5], ["Description", 32], ["HS code", 12], ["Pack size", 11, 1], ["Packages", 12, 1], ["Net weight", 14, 1], ["Gross weight", 14, 1]])}<tbody>`
      + rows.map((p, i) => `<tr><td>${i + 1}</td><td class="desc">${desc(p.desc)}</td><td>${tx(p.hscode)}</td><td class="r">${kg(L.num(p.bagKg))}</td>`
        + `<td class="r">${L.qty(L.num(p.bags))} ${(low(tx(p.pkg)) || "Bags").toLowerCase()}</td><td class="r">${kg(L.packNet(p))}</td><td class="r">${kg(L.num(p.gross))}</td></tr>`).join("")
      + `</tbody></table><div class="sum"><div class="notes">${note("Marking", nl(d.marking))}${note("Tolerance", tx(d.packTolerance))}</div>`
      + `<div class="total">Total packages<div class="big">${L.qty(t.bags)} ${kinds.length === 1 ? kinds[0].toLowerCase() : "packages"}</div>`
      + `<div class="alt">Net weight &nbsp;${L.money(t.net)} kg<br>Gross weight &nbsp;${L.money(t.gross)} kg</div></div></div>`;
  }

  const TITLES = { invoice: "COMMERCIAL INVOICE", proforma: "PROFORMA INVOICE", quotation: "QUOTATION", purchase: "PURCHASE ORDER" };
  const NAMES = { invoice: ["Commercial Invoice", "Invoice"], proforma: ["Proforma Invoice", "Invoice"], quotation: ["Quotation", "Quotation"], purchase: ["Purchase Order", "Purchase order"] };
  function trade(kind, d, s, o) {
    const po = kind === "purchase", [title, short] = NAMES[kind];
    const top = t => heading(t, short + " number", d.invNo, po ? "Order date" : short + " date", day(d.invDate)) + parties(kind, d);
    const sheets = [sheet(top(title) + goodsTable(kind, d) + (po ? "" : banks(d, s)) + foot(s, o, po ? d.terms : "",
      (kind === "quotation" ? "Prices are subject to change after the validity date. This is not an invoice.<br>" : "") + DECLARE))];
    if (kind === "invoice") sheets.push(sheet(top("Packing List") + packTable(d) + foot(s, o, "", DECLARE)));
    return page(`${CO} ${TITLES[kind]} ${d.invNo}`, sheets, o);
  }

  // bodyHTML must already be sanitised.
  function letter(d, bodyHTML, s, o) {
    return page(`${CO} LETTER ${d.ltrRef}`, [sheet(`<div class="ref"><div><div class="lab">Reference</div>${tx(d.ltrRef)}</div><div><div class="lab">Date</div>${day(d.ltrDate)}</div></div>`
      + `<div class="to">${nl(d.ltrTo)}</div><h1>${tx(d.ltrSubject)}</h1><div class="body">${bodyHTML}</div>`
      + `<div class="end">Yours faithfully,${sign(s, o)}</div>`, "flow")], o);
  }

  // p = {date, amount, earlier, ref}
  function receipt(d, p, s, o) {
    const cur = d.currency, total = L.linesTotal(d.goodsRows), due = L.round2(total - p.earlier - p.amount);
    return page(`${CO} RECEIPT ${d.invNo}`, [sheet(heading("Payment Receipt", "Against invoice", d.invNo, "Receipt date", day(p.date))
      + `<div class="info"><div class="who">${block("Received from", tx(d.buyerName), [nl(d.buyerAddr), d.buyerTax.trim() && `${tx(d.taxLabel)}: ${tx(d.buyerTax)}`].filter(Boolean).join("<br>"))}</div>`
      + facts([["Invoice date", day(d.invDate)], ["Purchase order", tx(d.poNo)], ["Payment terms", tx(d.payTerms)], ["Payment reference", tx(p.ref)],
        ["Invoice total", cash(total, cur)], ["Received earlier", p.earlier > 0 ? cash(p.earlier, cur) : ""], ["Balance due", cash(due, cur)]]) + `</div>`
      + `<div class="sum" style="margin-top:34px"><div class="notes"><div><i>In words:</i> ${inWords(p.amount, cur)}</div>`
      + `<div>We, Carbon King FZCO, confirm receipt of this amount ${due <= 0 ? "in full settlement of" : "in part payment of"} invoice ${tx(d.invNo)}.</div></div>`
      + `<div class="total">Amount received<div class="big">${cash(p.amount, cur)}</div></div></div>` + foot(s, o))], o);
  }

  root.Docs = { trade, letter, receipt, esc, cash, SYM };
})(window);
