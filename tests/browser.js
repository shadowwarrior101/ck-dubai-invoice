// Drives the whole site in Chromium with a stand-in database (no network
// writes) and prints real PDFs. Needs playwright and poppler (pdftotext).
// Usage: node tests/browser.js <output folder>
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), http = require("http");
const { execFileSync } = require("child_process"), assert = require("assert/strict");
const ROOT = path.join(__dirname, ".."), OUT = process.argv[2] || fs.mkdtempSync(require("os").tmpdir() + "/ckd-");
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const stampFile = path.join(ROOT, "private/stamp-signature.png");
const STAMP = fs.existsSync(stampFile) ? "data:image/png;base64," + fs.readFileSync(stampFile, "base64") : PNG;
const bank = c => ({ currency: c, rows: [["Account holder name", "CARBON KING - FZCO"], ["Bank name", "TEST BANK"], ["Account number", "000" + c], ["IBAN", "AE00TEST" + c]] });
const MOCK = `(()=>{const db={ckd_settings:[{key:"banks",value:${JSON.stringify([bank("USD"), bank("AED")])}},{key:"stamp",value:${JSON.stringify(STAMP)}}],ckd_documents:JSON.parse(sessionStorage.db||"[]")};
const save=()=>sessionStorage.db=JSON.stringify(db.ckd_documents);window.__db=db;
const q=t=>{let op="select",f=[],likes=[],row;const o={select(){return o},order(){return o},range(){return o},insert(r){op="insert";row=r;return o},delete(){op="delete";return o},eq(k,v){f.push([k,v]);return o},like(k,v){likes.push([k,v.slice(0,-1)]);return o},
then(res){let data=db[t].filter(r=>f.every(([k,v])=>r[k]===v)&&likes.every(([k,v])=>r[k].startsWith(v))),error=null,count=data.length;
if(op==="insert"){if(window.__fail){error=window.__fail}else{db[t].unshift({id:crypto.randomUUID(),created_by:"u1",created_by_email:"me@example.com",created_at:new Date().toISOString(),...row});save()}}
if(op==="delete"){db[t]=db[t].filter(r=>!data.includes(r));save()}res({data,error,count})}};return o};
window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:sessionStorage.out?null:{user:{id:"u1",email:"me@example.com"}}}}),signOut:async()=>{sessionStorage.out=1},signInWithOtp:async()=>({}),verifyOtp:async({token})=>token==="123456"?(delete sessionStorage.out,{}):{error:{message:"Token has expired or is invalid"}}},
from:q,rpc:async(n,a)=>({data:n==="ckd_allowed"?true:Math.max(0,...db.ckd_documents.filter(r=>r.doc_type===a.p_doc_type&&r.doc_no.endsWith("/"+a.p_year)).map(r=>+r.doc_no.slice(a.p_prefix.length).split("/")[0]||0))})})}})();`;
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" };

(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, q.url === "/" ? "index.html" : q.url.split("?")[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "text/plain" }); r.end(e ? "" : b); }); }).listen(0);
  const base = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch();
  let n = 0;
  // Each scenario gets its own browser context, so they run side by side.
  const open = async () => {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  await ctx.route(/supabase-2/, r => r.fulfill({ contentType: "text/javascript", body: MOCK }));
  await ctx.route(/js\/config\.js/, r => r.fulfill({ contentType: "text/javascript", body: 'window.CKD_CONFIG={supabaseUrl:"x",supabaseKey:"x"}' }));
  ctx.setDefaultTimeout(4000);
  const p = await ctx.newPage(), errors = [];
  p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  p.on("dialog", d => d.accept());
  const ok = (c, m) => { assert.ok(c, m); console.log("ok", ++n, m); };
  // Sets fields directly (they may be on a hidden step) and fires the same events typing does.
  const set = o => p.evaluate(o => { for (const [k, v] of Object.entries(o)) { const e = document.getElementById(k), prop = e.type === "checkbox" ? "checked" : "value"; e[prop] = v; if (e[prop] !== v) throw new Error(k + " did not accept " + v); for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true })); } }, o);
  const cell = (l, i, k, v) => p.locator(`[data-list=${l}][data-i="${i}"][data-k=${k}]`).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, v);
  const toast = () => p.locator("#tMsg").textContent();
  const no = () => p.locator("#invNo").inputValue();
  const doc = async (name, act) => {
    const [w] = await Promise.all([ctx.waitForEvent("page"), act()]);
    await w.waitForFunction(() => window.__printed, null, { timeout: 15000 });
    const f = path.join(OUT, name + ".pdf"); await w.pdf({ path: f, preferCSSPageSize: true, printBackground: true });
    const title = await w.title(), html = await w.content(); await w.close();
    return { title, html, text: ["-layout", "-raw"].map(m => execFileSync("pdftotext", [m, f, "-"]).toString()).join("\n"), pages: +execFileSync("pdfinfo", [f]).toString().match(/Pages:\s+(\d+)/)[1] };
  };
  const gen = name => doc(name, () => p.evaluate(() => makePDF()));
  const has = (d, ...xs) => xs.forEach(x => ok(d.text.replace(/\s+/g, "").toLowerCase().includes(x.replace(/\s+/g, "").toLowerCase()), `prints "${x}"`));

  await p.goto(base);
  const noErrors = () => assert.deepEqual(errors.filter(e => !/^Could not (log in with that code|save the record)/.test(e)), []);
  return { ctx, p, ok, set, cell, toast, no, doc, gen, has, noErrors };
  };

  const scenarios = [async () => {
  const { p, ok, set, cell, toast, gen, has, noErrors } = await open();
  // Login
  await p.evaluate(() => { sessionStorage.out = 1; }); await p.reload();
  ok(await p.locator("#authGate").isVisible(), "signed-out visitor sees only the login screen");
  await p.fill("#authEmail", "me@example.com"); await p.click("#authBtn"); await p.fill("#authCode", "000000"); await p.click("#authCodeBtn");
  await p.waitForFunction(() => /invalid/.test(authMsg && document.getElementById("authMsg").textContent)); ok(true, "wrong code is refused");
  await p.fill("#authCode", "123456"); await p.click("#authCodeBtn"); await p.waitForSelector("#authGate", { state: "hidden" }); ok(true, "right code logs in");
  await p.screenshot({ path: path.join(OUT, "form1.png"), fullPage: true });

  // Numbering
  await set({ invDate: "2026-12-30" }); await p.waitForFunction(() => document.getElementById("invNo").value === "CKFZCO/002/26-27"); ok(true, "next invoice is 002/26-27");
  await set({ invDate: "2027-01-02" }); await p.waitForFunction(() => document.getElementById("invNo").value === "CKFZCO/001/27-28"); ok(true, "January date starts 001/27-28");

  // Required fields
  await p.evaluate(() => go(3)); ok(/Inco/.test(await toast()), "missing Inco terms stops the jump");

  // Commercial invoice from the sample PDF
  await set({ invDate: "2026-01-09", invNo: "CKFZCO/001/26-27", poNo: "8086", poDate: "2025-11-29", inco: "CFR JEBEL ALI", payTerms: "60% ADV, 40% UPON BL DRAFT AND OTHER DOCS", buyerName: "SAMPLE INDUSTRIES L.L.C.", buyerAddr: "P.O. Box : 000000\nDUBAI, UNITED ARAB EMIRATES", buyerPhone: "+971 4 0000000", buyerTax: "100000000000003", packaging: "800KGS BIG BAGS & 25KGS BAG WITHOUT PALLETS" });
  await p.evaluate(() => go(1)); await p.click("#pod-trigger"); await p.fill("#portSearch", "jebel"); await p.press("#portSearch", "Enter"); ok(await p.locator("#pod").inputValue() === "Jebel Ali Port, Dubai, UAE", "port picker");
  await set({ podManual: "JEBEL ALI, UAE" });
  await p.screenshot({ path: path.join(OUT, "form2.png"), fullPage: true });
  await cell("goods", 0, "qty", "44"); await cell("goods", 0, "rate", "550"); await p.evaluate(() => go(3));
  ok(await p.locator("#s3").isVisible(), "reaches step 4");
  await p.evaluate(() => makePDF()); ok(/Packing row 1/.test(await toast()), "empty packing list stops the download");
  await cell("pack", 0, "bagKg", "800"); await cell("pack", 0, "bags", "53"); await cell("pack", 0, "gross", "42,650");
  ok(/Please check/.test(await p.locator("#packNote").textContent()), "packing weight that differs from the invoice is flagged");
  await p.evaluate(() => addPack()); await cell("pack", 1, "bagKg", "25"); await cell("pack", 1, "bags", "64"); await cell("pack", 1, "gross", "1631.6");
  ok(!/Please check/.test(await p.locator("#packNote").textContent()), "matching weight is not flagged");
  await p.screenshot({ path: path.join(OUT, "form4.png"), fullPage: true });
  let d = await gen("invoice");
  ok(d.pages === 2, "invoice + packing list = 2 pages"); ok(d.title === "CARBON KING FZCO COMMERCIAL INVOICE CKFZCO-001-26-27", "PDF file name");
  has(d, "COMMERCIAL INVOICE", "PACKING LIST", "License number 51006", "9 January 2026", "8086, dated 29/11/2025", "TRN NO: 100000000000003", "$ 24,200.00", "Exchange rate $ 1 = DHS 3.6725", "DHS 88,874.50", "117 BAGS", "42,650 kg", "Gross weight 44,281.60 kg", "Account number 000USD", "Account number 000AED", "TWENTY-FOUR THOUSAND TWO HUNDRED");
  ok(!/GST|IEC|LUT|ROURKELA|INR|₹|LLP|Valid until/i.test(d.text), "nothing from the India company, no validity");
  await gen("invoice"); ok(await p.evaluate(() => __db.ckd_documents.length) === 1, "printing again adds no second record");

  // Records, reload, conversion
  await p.evaluate(() => showRecords()); await p.waitForSelector(".rec-table"); await p.screenshot({ path: path.join(OUT, "records.png") });
  for (const [btn, ext] of [["CSV", "csv"], ["Excel", "xlsx"]]) { const [dl] = await Promise.all([p.waitForEvent("download"), p.click(`.rec-footer >> text=${btn}`)]); ok(dl.suggestedFilename().endsWith(ext), btn + " export"); }

  noErrors(); }, async () => {
  const { ctx, p, ok, set, cell, toast, no, doc, gen, has, noErrors } = await open();
  // Proforma from the sample PDF
  await p.waitForSelector("#authGate", { state: "hidden" }); await p.click("[data-kind=proforma]"); await set({ invDate: "2026-11-25" });
  await p.waitForFunction(() => document.getElementById("invNo").value === "CKFZCO/PI/1126/26-27"); ok(true, "next proforma is 1126");
  await set({ validDays: "", inco: "FOB CAT LAI PORT, VIETNAM" }); await p.evaluate(() => go(1)); ok(/validity/.test(await toast()), "validity is required on a proforma");
  await set({ validDays: "30", ctType: "FCL 40 FT. X 3", payTerms: "50% ADVANCE, 50% UPON DRAFT BL AND OTHER DOCS", buyerName: "SAMPLE Metals Group", buyerAddr: "Address: 1 Example Square, Giza,\nEgypt", buyerAttn: "Mr. Example", buyerPhone: "01000000000\n01000000001", buyerEmail: "buyer@example.com", taxLabel: "EGYPTIAN IMPORTER TAX ID", buyerTax: "000000000", egypt: true, exporterCountry: "VIETNAM", coo: "VIETNAM", polManual: "CAT LAI PORT, VIETNAM", podManual: "EL DEKHEILA PORT, EGYPT", tolerance: "3%", packaging: "25 KG PP LAMINATED BAGS WITHOUT PALLETS", grossWt: "84,672.00", netWt: "84,000.00", leadTime: "35-40 DAYS" });
  await cell("goods", 0, "desc", "ACTIVATED CARBON FOR INDUSTRIAL USE; NOT FOR USE IN FOOD PRODUCTS\nSize : 6x12"); await cell("goods", 0, "qty", "84"); await cell("goods", 0, "rate", "4300");
  await p.evaluate(() => { go(2); addCharge("ACID CHARGES"); }); await cell("goods", 1, "amount", "200");
  await p.screenshot({ path: path.join(OUT, "form3.png"), fullPage: true });
  d = await gen("proforma"); ok(d.pages === 1, "proforma is 1 page");
  has(d, "PROFORMA INVOICE", "CKFZCO/PI/1126/26-27", "25 December 2026 (30 days)", "Egyptian NAFEZA ACID no.", "Foreign exporter country", "Subtotal", "ACID CHARGES", "$ 361,400.00", "DHS 1,327,241.50", "Gross / net weight: 84,672.00 / 84,000.00 KGS", "Production lead time: 35-40 DAYS", "38021000");
  ok(!/PACKING LIST/i.test(d.text), "no packing list on a proforma");
  await cell("goods", 0, "rate", "1000");
  await p.evaluate(() => { window.__fail = { code: "CKD02", message: "CKFZCO/PI/1126/26-27 was already issued at USD 361,400.00." }; });
  const [w] = await Promise.all([ctx.waitForEvent("page"), p.evaluate(() => { makePDF(); })]); await w.waitForEvent("close"); ok(/already issued/.test(await toast()), "refused price: no document opens, reason shown");
  await p.evaluate(() => { window.__fail = null; showRecords(); }); await p.waitForSelector(".rec-table"); await p.locator(".td-load").first().click();
  ok(await no() === "CKFZCO/PI/1126/26-27" && await p.locator("#egypt").isChecked() && await p.locator("#goodsBody tr").count() === 2, "record loads back into the form");
  await p.click("[data-kind=invoice]"); await p.waitForFunction(() => document.getElementById("invNo").value === "CKFZCO/002/26-27"); ok(await p.locator("#piNo").inputValue() === "CKFZCO/PI/1126/26-27", "proforma to invoice: new number, proforma reference kept");

  // Quotation, consignee options, hostile text
  await p.click("[data-kind=quotation]"); await p.waitForFunction(() => document.getElementById("invNo").value === "CKFZCO/QT/001/26-27");
  await set({ egypt: false, consigneeType: "order", notify: "NOTIFY CO\n<img src=x onerror=alert(1)>", ofCarrier: "MSC", lcNo: "LC-9", currency: "AED", bankShow: "AED" });
  d = await gen("quotation"); ok(d.pages === 1, "quotation is 1 page"); has(d, "Quotation number", "CKFZCO/QT/001/26-27", "TO THE ORDER", "NOTIFY CO", "DHS 361,400.00", "LC number", "LC-9", "Ocean freight carrier: MSC");
  ok(!/<img src=x/i.test(d.html) && !/TOTAL IN USD|EXCHANGE RATE|000USD/i.test(d.text), "typed HTML is inert; AED document has no USD total or account");

  // Drafts, address book, clone
  await p.evaluate(() => { openDrafts(); document.getElementById("draftName").value = "T"; saveDraft(); }); await set({ buyerName: "CHANGED" }); await p.evaluate(() => loadDraft(0)); ok(await p.locator("#buyerName").inputValue() === "SAMPLE Metals Group", "draft round trip");
  await p.evaluate(() => { document.getElementById("abLabel").value = "B"; saveAddress(); }); await set({ buyerName: "CHANGED", abSelect: "0" }); await p.evaluate(() => loadAddress()); ok(await p.locator("#buyerName").inputValue() === "SAMPLE Metals Group", "address book round trip");
  await p.evaluate(() => cloneDoc()); await p.waitForFunction(() => document.getElementById("invNo").value.startsWith("CKFZCO/QT/") && document.getElementById("invDate").value === todayISO()); ok(await p.locator("#buyerName").inputValue() !== "", "clone keeps the buyer");
  ok((await p.evaluate(() => Object.keys(localStorage))).every(k => k.startsWith("ckd_")), "browser storage kept apart from the India site");

  // Email, receipt
  await p.evaluate(() => openEmail()); d = await doc("email", () => p.evaluate(() => sendEmail())); ok(/mail\.google\.com.*QT/.test(d.html), "Gmail link is in the document window");
  await p.click("[data-kind=proforma]"); await p.evaluate(() => openReceipt()); await p.fill("#rcAmount", "999999999"); await p.evaluate(() => makeReceipt()); ok(/more than/.test(await toast()), "over-payment is refused");
  await p.fill("#rcAmount", "180,700"); d = await doc("receipt", () => p.evaluate(() => makeReceipt())); has(d, "PAYMENT RECEIPT", "DHS 180,700.00", "BALANCE DUE", "in part payment of"); ok(d.pages === 1, "receipt is 1 page");

  noErrors(); }, async () => {
  const { p, ok, set, gen, has, noErrors } = await open(); await p.waitForSelector("#authGate", { state: "hidden" });
  // Letter
  await p.click("[data-kind=letter]"); await set({ ltrTo: "The Manager\nExample Co", ltrSubject: "Supply" });
  await p.evaluate(() => { document.getElementById("ltrBody").innerHTML = "<div>Dear <b>Sir</b>,</div><div>" + "Long text. ".repeat(60) + '</div><img src=x onerror="alert(1)">'; });
  d = await gen("letter"); ok(d.pages === 1 && !/onerror/.test(d.html), "letter is 1 page and cleaned"); has(d, "Reference", "Supply", "Yours faithfully");
  await p.evaluate(() => { document.getElementById("ltrBody").innerHTML = "<div>" + "Long text. ".repeat(30) + "</div>".repeat(1) + ("<div>" + "Long text. ".repeat(30) + "</div>").repeat(25); });
  d = await gen("letter-long"); ok(d.pages >= 3 && d.pages <= 4, "long letter runs on: " + d.pages + " pages");

  // Many items, no stamp
  await p.click("[data-kind=proforma]"); await p.uncheck("#withSeal");
  await set({ inco: "FOB X", buyerName: "SAMPLE LTD", podManual: "X" });
  for (const [rows, max] of [[8, 1], [30, 4]]) {
    await p.evaluate(n => { goodsRows = Array.from({ length: n }, (_, i) => ({ desc: "ITEM " + (i + 1) + "\nIODINE 1000\nMESH 8X30", hscode: "38021000", unit: "METRIC TONNES", qty: "1", rate: "10" })); drawGoods(); refresh(); }, rows);
    await set({ invNo: "TEST/" + rows }); d = await gen("items-" + rows); ok(d.pages <= max, `${rows} items: ${d.pages} page(s)`); ok(Array.from({ length: rows }, (_, i) => new RegExp("ITEM " + (i + 1) + "\\b").test(d.text)).every(Boolean), "no item lost");
  }
  ok(!/<img class="stamp"/.test(d.html), "stamp can be left off");

  // Preview, phone width
  await p.evaluate(() => showPreview()); await p.waitForTimeout(800); await p.screenshot({ path: path.join(OUT, "preview.png") }); await p.evaluate(() => closeModals());
  await p.setViewportSize({ width: 390, height: 800 }); await p.evaluate(() => show(0)); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll on a phone"); await p.screenshot({ path: path.join(OUT, "phone.png") });
  noErrors(); }, async () => {
  const { p, ok, set, cell, toast, gen, has, noErrors, no } = await open(); await p.waitForSelector("#authGate", { state: "hidden" });
  // Purchase order from the sample PDF
  await p.waitForFunction(() => document.getElementById("invNo").value);
  await p.click("[data-kind=purchase]"); await set({ invDate: "2026-11-21" });
  await p.waitForFunction(() => document.getElementById("invNo").value === "CKFZCO/PO/1121/26-27"); ok(true, "order number follows the date");
  for (const id of ["poNo", "bankShow", "exRate", "validDays"]) ok(!await p.locator("#" + id).isVisible(), id + " is not on the purchase order form");
  await p.screenshot({ path: path.join(OUT, "po1.png"), fullPage: true });
  await p.evaluate(() => go(1)); ok(/delivery terms/.test(await toast()), "delivery terms are required");
  // Values left over from other document types must not print.
  await set({ poNo: "LEFTOVER", egypt: true, acidNo: "LEFTOVER", notify: "LEFTOVER", freightNote: "LEFTOVER", ofCarrier: "LEFTOVER", piNo: "LEFTOVER" });
  await set({ ctType: "FCL 40 HC.", inco: "FOB LOADED IN CONTAINER", payTerms: "100% TT ADVANCE" }); await p.evaluate(() => go(1));
  ok(!await p.locator("#egypt").isVisible() && !await p.locator("#notify").isVisible(), "Egypt and notify party are hidden");
  await p.evaluate(() => go(2)); ok(/supplier/.test(await toast()), "supplier is required");
  await set({ buyerName: "Sample Supplier Co., Ltd", buyerAddr: "1 Example Road, Hanoi City,\nVietnam", buyerPhone: "+84 000 000000", buyerLicense: "sup-777", coo: "VIETNAM", polManual: "CAT LAI, HO CHI MINH PORT, VN" });
  await p.screenshot({ path: path.join(OUT, "po2.png"), fullPage: true });
  await cell("goods", 0, "desc", "ACTIVATED CARBON FOR INDUSTRIAL USE; NOT FOR USE IN FOOD PRODUCTS\nSIZE 6 X 12 US MESH"); await cell("goods", 0, "qty", "336"); await cell("goods", 0, "rate", "3600");
  await set({ tolerance: "10%", packaging: "25KGS BAGS WITHOUT PALLETS", schedule: "3 CONTAINERS EVERY MONTH IN 4 MONTHS", grossWt: "336,000", netWt: "338,688" });
  await p.evaluate(() => go(3)); ok(await p.locator("#s3").isVisible(), "port of discharge is optional"); ok(/less than net/.test(await p.locator("#wtNote").textContent()), "gross below net is flagged");
  await set({ grossWt: "338,688", netWt: "336,000" }); ok(!await p.locator("#wtNote").textContent(), "flag clears"); await p.screenshot({ path: path.join(OUT, "po4.png"), fullPage: true });
  let d = await gen("purchase"); ok(d.pages === 1, "purchase order is 1 page");
  has(d, "PURCHASE ORDER", "Purchase order number", "CKFZCO/PO/1121/26-27", "Order date", "21 November 2026", "Delivery terms", "FOB LOADED IN CONTAINER", "$ 1,209,600.00", "Delivery schedule: 3 CONTAINERS", "TERMS AND CONDITIONS", "120 days Quality Warranty", "Gross / net weight: 338,688 / 336,000 KGS");
  ok(/Purchase order number<.*Exporter<.*Sample Supplier.*License number sup-777.*Bill to<.*Carbon King FZCO.*License number 51006/s.test(d.html), "supplier is the exporter; Carbon King, with its license, is billed");
  ok(!/LEFTOVER|INVOICE|PURCHASE ORDER #|USD account|IBAN|EXCHANGE|TOTAL IN AED|VALID|SUBTOTAL|EGYPTIAN/i.test(d.text), "no PO # line, bank details, AED total or leftovers");
  await p.evaluate(() => cloneDoc()); await set({ invDate: "2026-11-21" }); await p.waitForFunction(() => document.getElementById("invNo").value === "CKFZCO/PO/1121-2/26-27"); ok(true, "second order on one day gets 1121-2");
  await p.evaluate(() => { addCharge("OCEAN FREIGHT"); }); await cell("goods", 1, "amount", "1000"); d = await gen("purchase-freight"); has(d, "Subtotal", "$ 1,210,600.00");
  await p.evaluate(() => showRecords()); await p.waitForSelector(".td-type.purchase"); await p.locator(".td-load").nth(1).click(); ok(await no() === "CKFZCO/PO/1121/26-27" && await p.locator("#schedule").inputValue() !== "", "purchase order loads back");
  await p.click("[data-kind=invoice]"); await p.waitForFunction(() => document.getElementById("invNo").value === "CKFZCO/002/26-27"); ok(!await p.evaluate(() => build({}).includes("sup-777")) && await p.locator("#buyerLicense").inputValue() === "SUP-777".toLowerCase(), "supplier license is kept but not printed on an invoice"); ok(await p.locator("[for=inco]").textContent() === "Inco Terms *" && await p.locator("#bankShow").isVisible(), "invoice wording and bank details come back");
  noErrors(); }];
  if (process.env.ONLY) scenarios.splice(0, scenarios.length, scenarios[+process.env.ONLY]);
  await Promise.all(scenarios.map(f => f())); console.log("ok no console errors\nPDFs and screenshots: " + OUT);
  await b.close(); srv.close();
})().catch(e => { console.error("FAILED", e); process.exit(1); });
