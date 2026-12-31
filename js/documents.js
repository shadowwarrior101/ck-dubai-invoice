// Builds the printable documents. Pure functions: form data in, HTML out.
// d = form data (see formData() in app.js), s = private settings from the
// database ({banks, stamp}), opts = {seal, print, preview, gmailUrl}.
(function (root) {
  const L = root.Logic;
  const CO = "CARBON KING FZCO";
  const ADDRESS = "DSO IFZA, IFZA PROPERTIES, DUBAI SILICON OASIS, DUBAI, UAE";
  const LICENSE = "LICENSE NUMBER - 51006";
  const SYM = { USD: "$", AED: "DHS", EUR: "€", GBP: "£" };

  const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const up = s => esc(String(s == null ? "" : s).trim().toUpperCase());
  const nl = s => up(s).replace(/\n/g, "<br>");
  const cash = (n, cur) => (SYM[cur] || cur) + " " + L.money(n);

  const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#4a4a4a;color:#000;font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{position:fixed;top:0;left:0;right:0;height:52px;z-index:9;background:#111;border-bottom:3px solid #FDAD00;display:flex;align-items:center;justify-content:space-between;padding:0 20px;color:#fff;font-size:13px;font-weight:700}
.tb-actions{display:flex;gap:8px}
.tb-btn{font:600 12px Arial,sans-serif;border:1px solid #FDAD00;color:#FDAD00;background:none;padding:8px 16px;border-radius:99px;cursor:pointer;text-decoration:none}
.tb-btn.primary{background:#FDAD00;color:#111}
.stage{padding:76px 16px 40px;display:flex;flex-direction:column;align-items:center;gap:24px}
.stage.bare{padding:20px 16px}
.sheet{width:210mm;min-height:297mm;background:#fff;padding:0 13mm}
.pg{width:100%;border-collapse:collapse}.pg>*>tr>td{padding:0}
.edge{height:11mm}
.mast{text-align:center}
.mast svg{width:104mm;height:auto;display:block;margin:0 auto 2.2mm}
.mast .addr{font-family:Rockwell,Rokkitt,"Roboto Slab",serif;font-size:14px;letter-spacing:.01em;padding-bottom:2.6mm;border-bottom:1.5px solid #000}
.mast .lic{font-family:Copperplate,"Copperplate Gothic Bold",Cinzel,serif;font-weight:700;font-size:10px;letter-spacing:.1em;padding:1.3mm 0;border-bottom:1.5px solid #000}
h1{font-family:Rockwell,Rokkitt,"Roboto Slab",serif;font-weight:500;font-size:29px;letter-spacing:.09em;color:#F27200;-webkit-text-stroke:.7px #000;text-align:center;margin:3.2mm 0 2.6mm;line-height:1.05}
table.t{width:100%;border-collapse:collapse;font-size:10.5px;line-height:1.32}
.t th,.bar{background:#FDAD00;font-weight:700}
.info{display:grid;grid-template-columns:1fr 1fr;gap:3.2mm;font-size:10.5px;line-height:1.38;margin-bottom:1.2mm}
.box{border:1.5px solid #000;display:flex;flex-direction:column}
.bar{padding:5px 7px;border-bottom:1.5px solid #000;font-size:11px}
.box .in{padding:6px 7px;flex:1;min-height:23mm}
.box .in.own{flex:none;min-height:0;padding-bottom:9px}.bar.mid{border-top:1.5px solid #000}
.terms{margin-bottom:3mm;line-height:1.45}.terms ul{padding-left:4.5mm}
.box .in b.nm{font-size:12px;display:block;margin-bottom:5px}
.box .end{border-top:1px solid #aaa;padding:5px 7px;min-height:9mm;font-weight:700}
.kv{font-weight:700}
.sub{margin-top:5px;padding-top:5px;border-top:1px solid #ccc}
.items{border:1.5px solid #000}
.items th{border:1px solid #444;border-bottom:1.5px solid #000;padding:5px 5px;font-size:10.5px;text-align:center;vertical-align:top}
.items td{border:1px solid #c8c8c8;padding:6px 6px;vertical-align:top}
.items tr{break-inside:avoid}
.items .g td{padding-top:8px;padding-bottom:16px}
.c{text-align:center}.r{text-align:right;white-space:nowrap}
.items td.sl{border-left:none;font-weight:700;text-align:center}
.items td.tl,.items td.ta{border:1.5px solid #000;font-weight:700}
.items td.ta{font-size:12px}
.items tr.top td{border-top:1.5px solid #000}
.desc b{display:block;margin-bottom:3px}
.words{font-size:9.5px;font-weight:700;padding:2mm 0 0}
.note{font-size:9.5px;padding-top:1.5mm}
.banks{margin-top:4mm;display:grid;gap:0;font-size:10.5px;line-height:1.42;break-inside:avoid}
.banks.two{grid-template-columns:1fr 1fr}
.banks>div{border:1px solid #aaa}.banks>div+div{border-left:none}
.banks .bar{border-bottom:1px solid #aaa}
.banks .in{padding:6px 7px;font-weight:700;overflow-wrap:anywhere}
.foot{break-inside:avoid;margin-top:5mm;font-size:11px}
.for{text-align:right;font-weight:700}
.stamp{height:27mm;margin:0 0 -2mm auto;display:block;width:auto}
.stamp.blank{width:42mm;margin-bottom:0}
.decl{margin-top:1mm;line-height:1.4}
.letter{font-size:11pt;line-height:1.6;margin-top:7mm}
.letter .ref{display:flex;justify-content:space-between;font-weight:700;margin-bottom:7mm;font-size:10pt}
.letter .to{margin-bottom:5mm;line-height:1.45}.letter .subj{font-weight:700;margin-bottom:5mm}
.letter .body p,.letter .body div{margin-bottom:3mm}
.letter .for,.letter .stamp{text-align:left;margin-left:0}
.receipt td{border:1px solid #c8c8c8;padding:8px;font-size:11px}.receipt td:first-child{font-weight:700;width:38%;background:#FFF6E3}
.receipt{border:1.5px solid #000}
.paid{display:flex;justify-content:space-between;align-items:center;background:#FDAD00;border:1.5px solid #000;margin-top:5mm;padding:10px 12px;font-weight:700;font-size:12px}.paid span:last-child{font-size:20px}
@media print{html,body{background:#fff}.toolbar{display:none}.stage,.stage.bare{display:block;padding:0}
.sheet{width:auto;min-height:0;break-after:page}.sheet:last-child{break-after:auto}
@page{size:A4;margin:0}}`;

  // Shrinks a sheet that is slightly too long for one A4 page. Beyond 72% the
  // text would be too small to read, so the document runs onto further pages
  // instead (table headings repeat, rows are not split).
  const FIT = `<script>function fit(){var mm=96/25.4,room=(297-22)*mm*0.985;
document.querySelectorAll(".fit").forEach(function(f){f.style.zoom="";var h=f.getBoundingClientRect().height,z=1;if(!h)return;
for(var i=0;i<8&&h>room;i++){z*=room/h;f.style.zoom=z;h=f.getBoundingClientRect().height}
if(z<0.72)f.style.zoom=0.9})}
addEventListener("load",fit);addEventListener("beforeprint",fit);document.fonts&&document.fonts.ready.then(fit);fit();<\/script>`;
  const PRINT = `<script>addEventListener("load",function(){var go=function(){setTimeout(function(){fit();print()},400)};
document.fonts?Promise.race([document.fonts.ready,new Promise(function(r){setTimeout(r,3000)})]).then(go):go()});<\/script>`;

  function mast() {
    return `<div class="mast">${root.WORDMARK}<div class="addr">${ADDRESS}</div><div class="lic">${LICENSE}</div></div>`;
  }
  function sheet(inner, fit = true) {
    return `<div class="sheet"><table class="pg"><thead><tr><td><div class="edge"></div></td></tr></thead>`
      + `<tfoot><tr><td><div class="edge"></div></td></tr></tfoot><tbody><tr><td><div${fit ? ' class="fit"' : ""}>${mast()}${inner}</div></td></tr></tbody></table></div>`;
  }
  function page(title, sheets, o) {
    // window.print() uses the page title as the suggested PDF file name.
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title.replace(/[\/\\:*?"<>|]+/g, "-"))}</title>`
      + `<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@700&family=Rokkitt:wght@400;500&display=swap" rel="stylesheet">`
      + `<style>${CSS}</style></head><body>`
      + (o.preview ? "" : `<div class="toolbar"><span>${CO}</span><div class="tb-actions">`
        + (o.gmailUrl ? `<a class="tb-btn" href="${esc(o.gmailUrl)}" target="_blank" rel="noopener">✉ Open Gmail draft</a>` : "")
        + `<button class="tb-btn primary" onclick="print()">Print / Save PDF</button></div></div>`)
      + `<div class="stage${o.preview ? " bare" : ""}">${sheets.join("")}</div>${FIT}${o.print ? PRINT : ""}</body></html>`;
  }
  // The image, or a blank space of the same height for stamping by hand.
  function stamp(s, o) {
    return o.seal && s.stamp ? `<img class="stamp" src="${esc(s.stamp)}" alt="">` : `<div class="stamp blank"></div>`;
  }
  function foot(s, o, terms) {
    const list = String(terms || "").split("\n").map(t => t.replace(/^[\s•*-]+/, "").trim()).filter(Boolean);
    return `<div class="foot"><div class="for">FOR</div>${stamp(s, o)}<div class="for">${CO}</div>`
      + (list.length ? `<div class="terms"><b>TERMS AND CONDITIONS</b><ul>${list.map(t => `<li>${esc(t)}</li>`).join("")}</ul></div>` : "")
      + `<div class="decl"><b>DECLARATION</b><br>We declare that the above information is true and correct to the best of our knowledge.</div></div>`;
  }

  // ── Bill To + document details. Only filled fields print. ──
  function parties(kind, d) {
    const line = (k, v) => v ? `<div class="kv">${k} : ${v}</div>` : "";
    const dated = (no, iso) => up(no) + (no && iso ? ", DT: " + iso.split("-").reverse().join("/") : "");
    const po = kind === "purchase", egypt = d.egypt && !po;
    const numLabel = kind === "quotation" ? "QUOTATION NUMBER" : po ? "PURCHASE ORDER NUMBER" : "INVOICE NUMBER";
    let left = `<b class="nm">${up(d.buyerName)}</b>${nl(d.buyerAddr)}`;
    if (d.buyerCountry.trim()) left += `<br>${up(d.buyerCountry)}`;
    if (po && d.buyerLicense.trim()) left += `<br>LICENSE NUMBER - ${up(d.buyerLicense)}`;
    if (d.buyerAttn.trim()) left += `<br>ATTN: ${up(d.buyerAttn)}`;
    if (d.buyerPhone.trim()) left += `<br>TEL: ${nl(d.buyerPhone)}`;
    if (d.buyerEmail.trim()) left += `<br>EMAIL: ${esc(d.buyerEmail.trim())}`;
    if (d.agent.trim()) left += `<br>AGENT: ${up(d.agent)}`;
    if (!po && d.consigneeType === "order") left += `<div class="sub"><b>CONSIGNEE :</b> TO THE ORDER</div>`;
    if (!po && d.consigneeType === "named" && d.consignee.trim()) left += `<div class="sub"><b>CONSIGNEE :</b><br>${nl(d.consignee)}</div>`;
    if (!po && d.notify.trim()) left += `<div class="sub"><b>NOTIFY PARTY :</b><br>${nl(d.notify)}</div>`;
    const end = [];
    if (d.buyerTax.trim()) end.push(`${up(d.taxLabel)} : ${up(d.buyerTax)}`);
    if (egypt) end.push(`EGYPTIAN NAFEZA ACID NO. : ${up(d.acidNo)}`);   // printed blank while pending
    const right = line(kind === "quotation" ? "QUOTATION DATE" : po ? "ORDER DATE" : "INVOICE DATE", L.longDate(d.invDate))
      + (kind === "invoice" || po ? "" : line("QUOTATION VALIDITY", L.validityText(d.validDays, d.invDate)))
      + (po ? "" : line("PURCHASE ORDER #", dated(d.poNo, d.poDate)))
      + line("CONTRACT NO.", dated(d.ctNo, d.ctDate))
      + (kind === "proforma" || po ? "" : line("PROFORMA INVOICE NO.", dated(d.piNo, d.piDate)))
      + line("LC NUMBER", dated(d.lcNo, d.lcDate))
      + line("LC ISSUING BANK", up(d.lcBank))
      + line("CONTAINER TYPE", up(d.ctType))
      + (egypt ? line("FOREIGN EXPORTER COUNTRY", up(d.exporterCountry)) : "")
      + line("COUNTRY OF ORIGIN OF GOODS", up(d.coo))
      + line("PORT OF LOADING", up(d.polText))
      + line("PORT OF DISCHARGE", up(d.podText))
      + line(po ? "DELIVERY TERMS" : "INCO TERMS", up(d.inco));
    // On a purchase order the other party sells to us: they are the exporter.
    const box = `<div class="in">${left}</div>${end.length ? `<div class="end">${end.join("<br>")}</div>` : ""}`;
    const party = po
      ? `<div class="bar">EXPORTER</div>${box}<div class="bar mid">BILL TO</div><div class="in own"><b class="nm">${CO}</b>${ADDRESS}<br>${LICENSE}</div>`
      : `<div class="bar">BILL TO</div>${box}`;
    return `<div class="info"><div class="box">${party}</div>`
      + `<div class="box"><div class="bar">${numLabel} : ${up(d.invNo)}</div><div class="in">${right}</div>`
      + (d.payTerms.trim() ? `<div class="end">PAYMENT TERMS : ${up(d.payTerms)}</div>` : "") + `</div></div>`;
  }
  // First line bold when the description has more than one.
  function desc(t) {
    const lines = up(t).split("\n");
    return lines.length > 1 ? `<b>${lines[0]}</b>${lines.slice(1).join("<br>")}` : lines[0];
  }

  // ── Goods, charges and totals ──
  function goodsTable(kind, d) {
    const cur = d.currency, rows = d.goodsRows, total = L.linesTotal(rows);
    const goods = rows.filter(r => !L.isCharge(r)), charges = rows.filter(L.isCharge);
    const units = [...new Set(goods.map(r => L.rateUnit(r.unit)))];
    const head = `<thead><tr><th style="width:7%">SL NO</th><th>DESCRIPTION</th><th style="width:11%">HS CODE</th><th style="width:9%">QTY</th><th style="width:11%">UNIT</th>`
      + `<th style="width:17%">RATE${units.length === 1 ? "/" + esc(units[0]) : ""}</th><th style="width:18%">AMOUNT</th></tr></thead>`;
    let body = goods.map((r, i) => `<tr class="g"><td class="sl">${i + 1}</td><td class="desc">${desc(r.desc)}</td><td class="c">${up(r.hscode)}</td>`
      + `<td class="c">${L.qty(L.num(r.qty))}</td><td class="c">${esc(L.unitName(r.unit))}</td>`
      + `<td class="r">${cash(L.num(r.rate), cur)}/${esc(L.rateUnit(r.unit))}</td><td class="r">${cash(L.lineAmount(r, rows), cur)}</td></tr>`).join("");
    body += "<!--sub-->" + charges.map(r => `<tr><td class="sl"></td><td colspan="4">${L.num(r.rate) > 0 ? cash(L.num(r.rate), cur) + " x " + L.qty(L.goodsQty(rows)) : ""}</td>`
      + `<td class="tl">${nl(r.desc)}</td><td class="ta r">${cash(L.lineAmount(r, rows), cur)}</td></tr>`).join("");

    const po = kind === "purchase", quote = kind === "proforma" || kind === "quotation";
    if (po && charges.length) body = body.replace("<!--sub-->", () => `<tr><td class="sl"></td><td colspan="4"></td><td class="tl">SUB TOTAL</td><td class="ta r">${cash(L.linesTotal(goods), cur)}</td></tr>`);
    const q = L.qtyTotals(rows);
    body += `<tr class="top"><td class="sl"></td><td>${quote ? nl(d.freightNote) : ""}</td><td><b>QTY TOTAL</b></td>`
      + `<td class="c"><b>${q.map(x => x[0]).join("<br>")}</b></td><td class="c"><b>${q.map(x => esc(x[1])).join("<br>")}</b></td>`
      + `<td class="tl">TOTAL IN ${esc(cur)}</td><td class="ta r">${cash(total, cur)}</td></tr>`;
    const aed = po ? null : L.aedTotal(total, cur, d.exRate);
    if (aed != null) {
      body += `<tr><td class="sl"></td><td colspan="4"><b>EXCHANGE RATE : ${SYM[cur]} 1 = DHS ${esc(String(d.exRate).trim())}</b></td>`
        + `<td class="tl">TOTAL IN AED</td><td class="ta r">${cash(aed, "AED")}</td></tr>`;
    }
    const wide = h => { body += `<tr><td class="sl"></td><td colspan="6">${h}</td></tr>`; };
    if (d.packaging.trim()) wide(`<b>PACKAGING :</b> ${nl(d.packaging)}`);
    if (po && d.schedule.trim()) wide(`<b>DELIVERY SCHEDULE :</b> ${nl(d.schedule)}`);
    if (kind !== "invoice") {
      const w = [["GROSS WEIGHT", d.grossWt], ["NET WEIGHT", d.netWt]].filter(x => x[1].trim())
        .map(x => `<b>${x[0]} : ${up(x[1])} ${esc(d.wtUnit)}</b>`).join("<br>");
      const lead = d.leadTime.trim() ? `PRODUCTION LEAD TIME : ${up(d.leadTime)}` : "";
      if (w && lead) body += `<tr><td class="sl"></td><td colspan="2">${w}</td><td colspan="4" class="r">${lead}</td></tr>`;
      else if (w || lead) wide(w || lead);
      const of = [["OCEAN FREIGHT CARRIER", d.ofCarrier], ["FREIGHT RATE", d.ofRate], ["TRANSIT TIME", d.ofTransit]]
        .filter(x => x[1].trim()).map(x => `<b>${x[0]} :</b> ${up(x[1])}`).join(" &nbsp;|&nbsp; ");
      if (of && quote) wide(of);
    }
    body += `<tr class="top"><td class="sl"></td><td colspan="4"><b>${d.tolerance.trim() ? "TOLERANCE : " + up(d.tolerance) : ""}</b></td><td colspan="2" class="r"><b>E. &amp; OE.</b></td></tr>`;
    return `<table class="t items">${head}<tbody>${body}</tbody></table>`
      + `<div class="words">AMOUNT IN WORDS : ${root.amountInWords(total, cur)}</div>`
      + (kind === "quotation" ? `<div class="note">Prices are subject to change after the validity date. This is not an invoice.</div>` : "");
  }
  function banks(d, s) {
    const list = (s.banks || []).filter(b => d.bankShow === "both" || d.bankShow === b.currency);
    if (!list.length) return "";
    return `<div class="banks${list.length > 1 ? " two" : ""}">` + list.map(b =>
      `<div><div class="bar">BENEFICIARY ACCOUNT DETAILS (${esc(b.currency)})</div><div class="in">${b.rows.map(([k, v]) => up(k) + " : " + up(v)).join("<br>")}</div></div>`).join("") + `</div>`;
  }
  function packTable(d) {
    const rows = d.packRows, t = L.packTotals(rows);
    const kinds = [...new Set(rows.map(p => up(p.pkg) || "BAGS"))];
    const kg = n => L.qty(n) + " KGS";
    return `<table class="t items"><thead><tr><th style="width:7%">SL NO</th><th>DESCRIPTION</th><th style="width:11%">HS CODE</th><th style="width:11%">UNIT</th><th style="width:14%">QTY.</th><th style="width:15%">NET WEIGHT</th><th style="width:15%">GROSS WEIGHT</th></tr></thead><tbody>`
      + rows.map((p, i) => `<tr class="g"><td class="sl">${i + 1}</td><td class="desc">${desc(p.desc)}</td><td class="c">${up(p.hscode)}</td><td class="c">${kg(L.num(p.bagKg))}</td>`
        + `<td class="c">${L.qty(L.num(p.bags))} ${up(p.pkg) || "BAGS"}</td><td class="c">${kg(L.packNet(p))}</td><td class="c">${kg(L.num(p.gross))}</td></tr>`).join("")
      + `<tr class="top"><td class="sl"></td><td colspan="2"><b>GROSS WEIGHT : ${L.money(t.gross)} KGS<br>NET WEIGHT : ${L.money(t.net)} KGS</b></td>`
      + `<td class="tl c">TOTAL</td><td class="tl c">${L.qty(t.bags)} ${kinds.length === 1 ? kinds[0] : "PACKAGES"}</td><td class="tl c">${kg(t.net)}</td><td class="tl c">${kg(t.gross)}</td></tr>`
      + (d.marking.trim() ? `<tr><td class="sl"></td><td colspan="6"><b>MARKING :</b> ${nl(d.marking)}</td></tr>` : "")
      + `<tr class="top"><td class="sl"></td><td colspan="4"><b>${d.packTolerance.trim() ? "TOLERANCE : " + up(d.packTolerance) : ""}</b></td><td colspan="2" class="r"><b>E. &amp; OE.</b></td></tr></tbody></table>`;
  }

  const TITLES = { invoice: "COMMERCIAL INVOICE", proforma: "PROFORMA INVOICE", quotation: "QUOTATION", purchase: "PURCHASE ORDER" };
  function trade(kind, d, s, o) {
    const sheets = [sheet(`<h1>${TITLES[kind]}</h1>${parties(kind, d)}${goodsTable(kind, d)}${kind === "purchase" ? "" : banks(d, s)}${foot(s, o, kind === "purchase" ? d.terms : "")}`)];
    if (kind === "invoice") sheets.push(sheet(`<h1>PACKING LIST</h1>${parties(kind, d)}${packTable(d)}${foot(s, o)}`));
    return page(`${CO} ${TITLES[kind]} ${d.invNo}`, sheets, o);
  }

  // bodyHTML must already be sanitised.
  function letter(d, bodyHTML, s, o) {
    return page(`${CO} LETTER ${d.ltrRef}`, [sheet(`<div class="letter"><div class="ref"><span>Ref: ${esc(d.ltrRef)}</span><span>Date: ${L.longDate(d.ltrDate)}</span></div>`
      + `<div class="to">To,<br>${esc(d.ltrTo.trim()).replace(/\n/g, "<br>")}</div><div class="subj">Sub: ${esc(d.ltrSubject)}</div><div class="body">${bodyHTML}</div>`
      + `<div class="foot"><div>Yours faithfully,</div>${stamp(s, o)}<div class="for">For ${CO}</div><div>Authorised Signatory</div></div></div>`, false)], o);
  }

  // p = {date, amount, earlier, ref}
  function receipt(d, p, s, o) {
    const cur = d.currency, total = L.linesTotal(d.goodsRows), due = L.round2(total - p.earlier - p.amount);
    const row = (k, v) => v ? `<tr><td>${k}</td><td>${v}</td></tr>` : "";
    return page(`${CO} RECEIPT ${d.invNo}`, [sheet(`<h1>PAYMENT RECEIPT</h1><table class="t receipt"><tbody>`
      + row("RECEIPT DATE", L.longDate(p.date)) + row("RECEIVED FROM", up(d.buyerName)) + row(up(d.taxLabel), up(d.buyerTax))
      + row("AGAINST INVOICE", up(d.invNo)) + row("INVOICE DATE", L.longDate(d.invDate)) + row("PURCHASE ORDER #", up(d.poNo))
      + row("PAYMENT TERMS", up(d.payTerms)) + row("PAYMENT REFERENCE", up(p.ref)) + row("INVOICE TOTAL", cash(total, cur))
      + (p.earlier > 0 ? row("RECEIVED EARLIER", cash(p.earlier, cur)) : "") + row("BALANCE DUE", cash(due, cur))
      + `</tbody></table><div class="paid"><span>AMOUNT RECEIVED</span><span>${cash(p.amount, cur)}</span></div>`
      + `<div class="words">AMOUNT IN WORDS : ${root.amountInWords(p.amount, cur)}</div>`
      + `<div class="decl" style="margin-top:5mm;font-size:11px">We, ${CO}, confirm receipt of the above amount ${due <= 0 ? "in full settlement of" : "in part payment of"} invoice ${up(d.invNo)}.</div>`
      + `<div class="foot"><div class="for">FOR</div>${stamp(s, o)}<div class="for">${CO}</div></div>`)], o);
  }

  root.Docs = { trade, letter, receipt, esc, cash, SYM };
})(window);
