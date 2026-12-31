// Form behaviour. Calculations are in doc-logic.js, layouts in documents.js,
// login and records in doc-store.js.
const L = Logic, esc = Docs.esc;
const $ = id => document.getElementById(id);
const val = id => $(id).value;
const KINDS = { invoice: "Commercial Invoice", proforma: "Proforma Invoice", quotation: "Quotation", purchase: "Purchase Order" };

let kind = "invoice", step = 0, settings = {};
let goodsRows = [newGoods("STEAM ACTIVATED CARBON")], packRows = [newPack("STEAM ACTIVATED CARBON")];
function newGoods(desc = "") { return { desc, hscode: "38021000", unit: "METRIC TONNES", qty: "", rate: "" }; }
function newPack(desc = "", hscode = "38021000") { return { desc, hscode, bagKg: "", bags: "", pkg: "BAGS", gross: "" }; }

// Local date (toISOString is UTC: yesterday until 4 am in Dubai).
function todayISO() { const t = new Date(); return [t.getFullYear(), String(t.getMonth() + 1).padStart(2, "0"), String(t.getDate()).padStart(2, "0")].join("-"); }
let toastTimer;
function toast(msg, bad) {
  $("toast").style.cssText = bad ? "background:#B42318;color:#fff" : "background:#FDAD00;color:#111";
  $("tIco").textContent = bad ? "✕" : "✓"; $("tMsg").textContent = msg;
  $("toast").classList.add("show"); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), bad ? 7000 : 3500);
}
// Browser storage. The ckd_ prefix matters: the India site shares this address.
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("ckd_" + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem("ckd_" + k, JSON.stringify(v)); },
};

// ── Form state ─────────────────────────────────────────────────────────────
const fields = sel => [...document.querySelectorAll(sel)];
const read = el => el.type === "checkbox" ? el.checked : el.value;
const write = (el, v) => { if (el.type === "checkbox") el.checked = !!v; else el.value = v; };
const DEFAULTS = Object.fromEntries(fields("[data-f]").map(el => [el.id, read(el)]));

// Everything a saved record needs to be restored.
function formState() {
  const d = Object.fromEntries(fields("[data-f]").map(el => [el.id, read(el)]));
  d.invNo = d.invNo.trim().toUpperCase();
  return { kind, ...d, goodsRows: structuredClone(goodsRows), packRows: structuredClone(packRows) };
}
// Form state plus the worked-out port names, as documents.js expects it.
function formData() { return { ...formState(), polText: port("pol"), podText: port("pod") }; }
function port(id) { return val(id + "Manual").trim() || val(id); }

function restore(d) {
  fields("[data-f]").forEach(el => write(el, d[el.id] ?? DEFAULTS[el.id]));
  goodsRows = d.goodsRows?.length ? structuredClone(d.goodsRows) : [newGoods()];
  packRows = d.packRows?.length ? structuredClone(d.packRows) : [newPack()];
  autoNo = "";                        // the restored number is kept
  if (d.letter) { fields("[data-l]").forEach(el => write(el, d.letter[el.id] ?? "")); $("ltrBody").innerHTML = sanitizeRichText(d.letter.body); }
  drawGoods(); drawPack();            // before setKind, which reads the new rows
  setKind(d.kind in KINDS || d.kind === "letter" ? d.kind : "invoice");
}

function setKind(k) {
  kind = k;
  fields("#kindBar button").forEach(b => b.classList.toggle("active", b.dataset.kind === k));
  $("letterSection").hidden = k !== "letter";
  $("wizard").hidden = k === "letter";
  if (k === "letter") return;
  fields("[data-for]").forEach(el => { el.hidden = !el.dataset.for.split(" ").includes(k); });
  // Wording that differs on a purchase order.
  fields("[data-po]").forEach(el => { el.dataset.other ??= el.textContent; el.textContent = k === "purchase" ? el.dataset.po : el.dataset.other; });
  $("noLabel").firstChild.textContent = k === "quotation" ? "Quotation Number " : k === "purchase" ? "Order Number " : k === "proforma" ? "Proforma Number " : "Invoice Number ";
  $("stp3").textContent = k === "invoice" ? "④ Packing & Generate" : "④ Weights & Generate";
  $("genBtn").textContent = genLabel();
  suggestNumber(); refresh();
}
// Switching a loaded document to another type (proforma accepted, now invoice
// it) moves it to that type's number series and keeps the proforma reference.
function switchKind(k) {
  const no = val("invNo"), series = (no.match(/^CKFZCO\/(PI\/|QT\/|PO\/)?\d+(-\d+)?\/\d\d-\d\d$/) || [])[0] && (no.includes("/PI/") ? "proforma" : no.includes("/PO/") ? "purchase" : no.includes("/QT/") ? "quotation" : "invoice");
  const moved = k !== "letter" && series && series !== k;
  if (moved && no !== autoNo && series === "proforma" && k === "invoice" && !val("piNo")) { $("piNo").value = no; $("piDate").value = val("invDate"); }
  setKind(k);
  if (moved) suggestNumber(true);
}
function genLabel() { return "⤓ Download " + (kind === "invoice" ? "Invoice + Packing List" : KINDS[kind]) + " (PDF)"; }

// Everything on the page that depends on other fields.
function refresh() {
  const cur = val("currency"), total = L.linesTotal(goodsRows), po = kind === "purchase", aed = po ? null : L.aedTotal(total, cur, val("exRate"));
  fields(".cur").forEach(el => { el.textContent = cur; });
  $("exRateField").hidden = po || cur === "AED";
  $("exNote").textContent = L.num(val("exRate")) > 0 ? "Prints a total in AED." : "Leave blank for no AED total.";
  $("egyptRow").hidden = po || !$("egypt").checked;
  $("consigneeField").hidden = val("consigneeType") !== "named";
  const v = L.validityText(val("validDays"), val("invDate"));
  $("validityNote").textContent = v || "Whole days, 1 to 999.";
  $("grandTotal").textContent = Docs.cash(total, cur);
  $("aedLine").textContent = aed == null ? "" : "  =  " + Docs.cash(aed, "AED");
  $("bankPreview").innerHTML = (settings.banks || []).filter(b => ["both", b.currency].includes(val("bankShow")))
    .map(b => `<div class="bank"><h4>${esc(b.currency)} ACCOUNT</h4>${b.rows.map(([k, x]) => `<div><b>${esc(k)}:</b> ${esc(x)}</div>`).join("")}</div>`).join("");
  fields("#goodsBody [data-amt]").forEach(td => {
    const r = goodsRows[td.dataset.amt];
    if (td.tagName === "INPUT") { td.disabled = L.num(r.rate) > 0; if (td.disabled) td.value = L.lineAmount(r, goodsRows).toFixed(2); else if (td !== document.activeElement) td.value = r.amount || ""; }
    else td.textContent = Docs.cash(L.lineAmount(r, goodsRows), cur);
  });
  fields("#packBody [data-net]").forEach(td => { td.textContent = L.qty(L.packNet(packRows[td.dataset.net])); });
  const t = L.packTotals(packRows), kg = L.goodsKg(goodsRows), off = kg != null && kg > 0 && t.net > 0 && Math.abs(kg - t.net) > .5, light = t.gross > 0 && t.gross < t.net;
  $("packNote").className = "hint mt" + (off || light ? " bad" : "");
  $("packNote").textContent = `Total: ${L.qty(t.bags)} packages, net ${L.money(t.net)} kg, gross ${L.money(t.gross)} kg.`
    + (off ? ` The invoice says ${L.money(kg)} kg. Please check.` : "") + (light ? " Gross is less than net. Please check." : "");
  $("wtNote").textContent = L.num(val("netWt")) > 0 && L.num(val("grossWt")) > 0 && L.num(val("grossWt")) < L.num(val("netWt")) ? "Gross weight is less than net weight. Please check." : "";
  if (step === 3) summary(total, aed);
}
function summary(total, aed) {
  const box = (t, h) => `<div class="sb"><h4>${t}</h4><p>${h}</p></div>`;
  $("summaryGrid").innerHTML = box(KINDS[kind], `<strong>${esc(val("invNo"))}</strong><br>${L.longDate(val("invDate"))}`)
    + box(kind === "purchase" ? "Supplier" : "Bill to", esc(val("buyerName")) + "<br>" + esc(val("buyerTax"))) + box("Route", esc(port("pol") || "—") + " → " + esc(port("pod") || "—"))
    + box("Goods", L.qtyTotals(goodsRows).map(q => q[0] + " " + esc(q[1])).join(", "));
  $("summNo").textContent = "Total"; $("summTotal").textContent = Docs.cash(total, val("currency"));
  $("summAed").textContent = aed == null ? "" : Docs.cash(aed, "AED");
}

// ── Steps and checks ───────────────────────────────────────────────────────
function go(n) {
  for (let i = step; i < n; i++) { const p = problem(i); if (p) { show(i); report(p); return; } }
  show(n);
}
function show(n) {
  $("s" + step).hidden = true; step = n; $("s" + n).hidden = false;
  fields(".stp").forEach((s, i) => { s.className = "stp" + (i === n ? " on" : i < n ? " dn" : ""); });
  refresh(); scrollTo({ top: 0, behavior: "smooth" });
}
function report([msg, id]) { toast(msg, true); if (id) $(id)?.focus(); }
// First thing wrong on a step as [message, field to focus], or null.
function problem(n) {
  if (n === 0) {
    if (!val("invNo").trim()) return ["Enter the document number", "invNo"];
    if (!val("invDate")) return ["Enter the date", "invDate"];
    if (["proforma", "quotation"].includes(kind) && !L.validityText(val("validDays"), val("invDate"))) return ["Enter the validity in days (1 to 999)", "validDays"];
    if (!val("inco").trim()) return [kind === "purchase" ? "Enter the delivery terms" : "Enter the Inco terms", "inco"];
    if (kind !== "purchase" && val("currency") !== "AED" && val("exRate").trim() && !/^\d+(\.\d+)?$/.test(val("exRate").trim())) return ["The exchange rate must be a number", "exRate"];
  }
  if (n === 1) {
    if (!val("buyerName").trim()) return [`Enter the ${kind === "purchase" ? "supplier" : "buyer"}'s company name`, "buyerName"];
    if (kind !== "purchase" && !port("pod")) return ["Choose or type the port of discharge", "podManual"];
  }
  if (n === 2) {
    if (!goodsRows.some(r => !L.isCharge(r))) return ["Add at least one item"];
    for (const [i, r] of goodsRows.entries()) {
      if (!r.desc.trim()) return [`Row ${i + 1}: enter a description`];
      if (L.lineAmount(r, goodsRows) <= 0) return [`Row ${i + 1}: enter ${L.isCharge(r) ? "a rate or an amount" : "the quantity and rate"}`];
    }
  }
  if (n === 3 && kind === "invoice") {
    if (!packRows.length) return ["Add at least one packing list row"];
    for (const [i, p] of packRows.entries()) if (!p.desc.trim() || L.packNet(p) <= 0 || L.num(p.gross) <= 0) return [`Packing row ${i + 1}: fill in description, kg per bag, count and gross weight`];
  }
  return null;
}
function firstProblem(upto) {
  for (let i = 0; i <= upto; i++) { const p = problem(i); if (p) { show(i); report(p); return true; } }
  return false;
}

// ── Goods and packing rows ─────────────────────────────────────────────────
function inp(list, i, k, extra = "") { return `<input data-list="${list}" data-i="${i}" data-k="${k}" value="${esc((list === "goods" ? goodsRows : packRows)[i][k] ?? "")}" ${extra}/>`; }
function area(list, i) { return `<textarea data-list="${list}" data-i="${i}" data-k="desc" aria-label="Description" style="min-height:48px;resize:vertical">${esc((list === "goods" ? goodsRows : packRows)[i].desc)}</textarea>`; }
const N = 'class="mono" inputmode="decimal"';
function drawGoods() {
  $("goodsBody").innerHTML = goodsRows.map((r, i) => `<tr><td>${i + 1}</td><td>${area("goods", i)}</td>` + (L.isCharge(r)
    ? `<td colspan="3" class="hint">Charge. Enter a rate per unit of goods, or one amount.</td><td>${inp("goods", i, "rate", N + ' aria-label="Rate" placeholder="per unit"')}</td><td>${inp("goods", i, "amount", N + ` data-amt="${i}" aria-label="Amount" placeholder="amount" style="text-align:right"`)}</td>`
    : `<td>${inp("goods", i, "hscode", 'class="mono" aria-label="HS code"')}</td><td>${inp("goods", i, "unit", 'list="unit-options" aria-label="Unit"')}</td><td>${inp("goods", i, "qty", N + ' aria-label="Quantity"')}</td><td>${inp("goods", i, "rate", N + ' aria-label="Rate"')}</td><td class="mono" data-amt="${i}" style="text-align:right;white-space:nowrap"></td>`)
    + `<td><button class="del-btn" data-del="goods" data-i="${i}" aria-label="Remove row">✕</button></td></tr>`).join("");
}
function drawPack() {
  $("packBody").innerHTML = packRows.map((p, i) => `<tr><td>${i + 1}</td><td>${area("pack", i)}</td><td>${inp("pack", i, "hscode", 'class="mono" aria-label="HS code"')}</td><td>${inp("pack", i, "bagKg", N + ' aria-label="Kg per bag"')}</td>`
    + `<td>${inp("pack", i, "bags", N + ' aria-label="Count"')}</td><td>${inp("pack", i, "pkg", 'aria-label="Package type"')}</td><td class="mono" data-net="${i}" style="text-align:right"></td><td>${inp("pack", i, "gross", N + ' aria-label="Gross weight"')}</td>`
    + `<td><button class="del-btn" data-del="pack" data-i="${i}" aria-label="Remove row">✕</button></td></tr>`).join("");
}
function addGoods() { goodsRows.push(newGoods()); drawGoods(); refresh(); }
function addCharge(desc) { goodsRows.push({ charge: true, desc, rate: "", amount: "" }); drawGoods(); refresh(); }
function addPack() { const p = packRows.at(-1); packRows.push(newPack(p?.desc, p?.hscode)); drawPack(); refresh(); }
function packFromGoods() {
  if (packRows.some(p => p.bags || p.gross) && !confirm("Replace the packing rows with the goods list?")) return;
  packRows = goodsRows.filter(r => !L.isCharge(r)).map(r => newPack(r.desc, r.hscode)); drawPack(); refresh();
}
document.addEventListener("input", e => {
  const { list, i, k } = e.target.dataset;
  if (list) (list === "goods" ? goodsRows : packRows)[i][k] = e.target.value;
  if (list || e.target.dataset.f != null) refresh();
});
document.addEventListener("click", e => {
  const del = e.target.closest("[data-del]");
  if (del) { (del.dataset.del === "goods" ? goodsRows : packRows).splice(+del.dataset.i, 1); drawGoods(); drawPack(); refresh(); }
  const k = e.target.closest("#kindBar button"); if (k) switchKind(k.dataset.kind);
  if (e.target.closest("[data-close]") || e.target.matches(".modal-overlay,.rec-modal,.preview-modal")) closeModals();
});
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeModals(); closePorts(); } });
function closeModals() { fields(".modal-overlay.open,.rec-modal.open,.preview-modal.open").forEach(m => m.classList.remove("open")); $("previewFrame").src = "about:blank"; }

// ── Numbering ──────────────────────────────────────────────────────────────
// Filled in automatically until the user types their own number.
let autoNo = "", numberJob = 0;
async function suggestNumber(force) {
  if (kind === "letter" || (!force && val("invNo") && val("invNo") !== autoNo) || !DocStore.me()) return;
  const year = L.yearLabel(val("invDate") || todayISO()), series = kind, job = ++numberJob;
  $("invNo").value = autoNo = "";
  try {
    const next = L.BY_DATE.includes(series) ? L.dateNumber(series, val("invDate") || todayISO(), await DocStore.numbers(series, L.PREFIX[series]))
      : L.nextNumber(series, year, await DocStore.maxSeq(series, L.PREFIX[series], year));
    if (job !== numberJob || val("invNo")) return;            // superseded, or typed meanwhile
    $("invNo").value = autoNo = next; refresh();
  } catch (e) { toast(e.message + ". Type the number yourself.", true); }
}
$("invDate").addEventListener("change", () => suggestNumber());   // a new year has its own numbers
$("invNo").addEventListener("change", e => { e.target.value = e.target.value.trim().toUpperCase(); });
$("currency").addEventListener("change", e => { $("exRate").value = e.target.value === "USD" ? DEFAULTS.exRate : ""; refresh(); });

function cloneDoc() {
  if (kind === "letter") { toast("Clone works on every document except letters", true); return; }
  $("invDate").value = todayISO(); suggestNumber(true); show(0); toast("Copied with a new number and today's date");
}

// ── Ports ──────────────────────────────────────────────────────────────────
let portFor = "";
function drawPorts() {
  const q = val("portSearch").toLowerCase().trim();
  const hits = PORTS.filter(p => (p.code + " " + p.name + " " + p.country).toLowerCase().includes(q));
  $("portList").innerHTML = hits.map(p => `<div class="port-opt" data-label="${esc(p.name + ", " + p.country)}"><span class="port-code">${p.code}</span><span class="port-name">${esc(p.name)}</span><span class="port-country">${esc(p.country)}</span></div>`).join("") || '<div class="port-no-results">Not in the list. Type it in the box below the picker.</div>';
}
function closePorts() { $("portDropdown").classList.remove("open"); }
function pickPort(label) { $(portFor).value = label; $(portFor + "Manual").value = ""; paintPorts(); closePorts(); refresh(); }
function paintPorts() { ["pol", "pod"].forEach(id => { const t = $(id + "-trigger"); t.textContent = val(id) || "Search ports…"; t.classList.toggle("placeholder-text", !val(id)); }); }
fields("[data-port]").forEach(b => b.addEventListener("click", () => {
  portFor = b.dataset.port; $("portSearch").value = ""; drawPorts(); placePorts();
  $("portDropdown").classList.add("open"); $("portSearch").focus({ preventScroll: true });
}));
function placePorts() {
  const r = $(portFor + "-trigger").getBoundingClientRect();
  $("portDropdown").style.cssText = `left:${r.left}px;width:${r.width}px;top:${Math.max(8, Math.min(r.bottom + 4, innerHeight - 290))}px`;
}
$("portSearch").addEventListener("input", drawPorts);
$("portSearch").addEventListener("keydown", e => { if (e.key === "Enter") { const o = $("portList").querySelector(".port-opt"); if (o) pickPort(o.dataset.label); } });
$("portList").addEventListener("mousedown", e => { const o = e.target.closest(".port-opt"); if (o) { e.preventDefault(); pickPort(o.dataset.label); } });
document.addEventListener("mousedown", e => { if (!e.target.closest("#portDropdown,[data-port]")) closePorts(); });
addEventListener("scroll", () => { if ($("portDropdown").classList.contains("open")) placePorts(); }, true);

// ── Drafts and address book (this browser only) ────────────────────────────
function openDrafts() { drawDrafts(); $("draftModal").classList.add("open"); }
function drawDrafts() {
  $("draftList").innerHTML = store.get("drafts", []).map((d, i) => `<div class="draft-item"><div class="draft-item-info"><div class="draft-item-name">${esc(d.name)}</div><div class="draft-item-meta">${esc(d.savedAt)} • ${esc(d.data.invNo)} • ${esc(d.data.buyerName)}</div></div>
    <div class="draft-item-btns"><button class="ab-btn load" onclick="loadDraft(${i})">Load</button><button class="ab-btn del" onclick="deleteDraft(${i})">Delete</button></div></div>`).join("") || '<p class="hint">No saved drafts yet.</p>';
}
function saveDraft() {
  const name = val("draftName").trim(); if (!name) { toast("Enter a draft name first", true); return; }
  const letter = { ...Object.fromEntries(fields("[data-l]").map(el => [el.id, el.value])), body: letterBodyHTML() };
  store.set("drafts", [{ name, savedAt: new Date().toLocaleDateString("en-GB"), data: { ...formState(), letter } }, ...store.get("drafts", []).filter(d => d.name !== name)]);
  drawDrafts(); toast("Saved: " + name);
}
function loadDraft(i) { const d = store.get("drafts", [])[i]; restore(d.data); paintPorts(); show(0); closeModals(); toast("Loaded: " + d.name); }
function deleteDraft(i) { const a = store.get("drafts", []); if (!confirm(`Delete draft "${a[i].name}"?`)) return; a.splice(i, 1); store.set("drafts", a); drawDrafts(); }

function drawBook() { $("abSelect").innerHTML = '<option value="">— Saved companies —</option>' + store.get("book", []).map((e, i) => `<option value="${i}">${esc(e.label)}</option>`).join(""); }
function saveAddress() {
  const label = val("abLabel").trim(); if (!label) { toast("Enter a name for this company first", true); return; }
  const entry = { label, data: Object.fromEntries(fields("[data-ab]").map(el => [el.id, read(el)])) };
  const book = store.get("book", []).filter(e => e.label !== label); book.push(entry); book.sort((a, b) => a.label.localeCompare(b.label));
  store.set("book", book); drawBook(); toast("Saved: " + label);
}
function pickedAddress() { const e = store.get("book", [])[val("abSelect")]; if (!e || val("abSelect") === "") { toast("Choose a saved company first", true); return null; } return e; }
function loadAddress() { const e = pickedAddress(); if (!e) return; fields("[data-ab]").forEach(el => write(el, e.data[el.id] ?? DEFAULTS[el.id])); $("abLabel").value = e.label; paintPorts(); refresh(); toast("Loaded: " + e.label); }
function deleteAddress() { const e = pickedAddress(); if (!e || !confirm(`Delete "${e.label}" from the address book?`)) return; store.set("book", store.get("book", []).filter(x => x.label !== e.label)); drawBook(); }

// ── Documents ──────────────────────────────────────────────────────────────
const opts = more => ({ seal: $("withSeal").checked, ...more });
function letterData() { return Object.fromEntries(fields("[data-l]").map(el => [el.id, el.value])); }
function build(more) { return kind === "letter" ? Docs.letter(letterData(), letterBodyHTML(), settings, opts(more)) : Docs.trade(kind, formData(), settings, opts(more)); }
const blobURL = html => { const u = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" })); setTimeout(() => URL.revokeObjectURL(u), 60000); return u; };
function showPreview() { $("previewModal").classList.add("open"); $("previewFrame").src = blobURL(build({ preview: true })); }

function letterProblem() {
  for (const [id, what] of [["ltrRef", "reference"], ["ltrDate", "date"], ["ltrTo", "recipient"], ["ltrSubject", "subject"]]) if (!val(id).trim()) return ["Enter the " + what, id];
  return letterBodyHTML() ? null : ["Write the letter first", "ltrBody"];
}
// Opened straight away on the click: browsers block windows opened after a wait.
function openWindow() {
  const w = window.open("", "_blank");
  if (!w) toast("Your browser blocked the document window. Allow pop-ups for this site and try again.", true);
  else w.document.body.textContent = "Preparing document…";
  return w;
}
let busy = false;
async function makePDF(gmailUrl) {
  if (busy) return;
  if (kind === "letter") { const p = letterProblem(); if (p) { report(p); return; } }
  else if (firstProblem(3)) return;
  const w = openWindow(); if (!w) return;
  busy = true; $("genBtn").disabled = true;
  try {
    // Recorded first: if the database refuses the number or price, no PDF is made.
    if (kind !== "letter") await saveRecord();
    w.location = blobURL(build({ print: true, gmailUrl }));
    toast("Choose \"Save as PDF\" in the print window");
  } catch (e) { w.close(); toast(e.message, true); }
  finally { busy = false; $("genBtn").disabled = false; }
}

// ── Email ──────────────────────────────────────────────────────────────────
function openEmail() {
  if (firstProblem(3)) return;
  const po = kind === "purchase", d = formData(), what = kind === "invoice" ? "commercial invoice and packing list" : KINDS[kind].toLowerCase(), c = settings.contact || {};
  $("emailTo").value = d.buyerEmail;
  $("emailSubject").value = `${KINDS[kind]} ${d.invNo} — Carbon King FZCO` + (d.poNo.trim() && !po ? ` | PO ${d.poNo.trim()}` : "");
  $("emailBody").value = `Dear ${d.buyerAttn.trim() || d.buyerName.trim()},\n\nPlease find attached our ${what}.\n\n  Number : ${d.invNo}\n  Amount : ${Docs.cash(L.linesTotal(goodsRows), d.currency)}\n${[d.polText, d.podText].some(Boolean) ? `  Route  : ${[d.polText, d.podText].filter(Boolean).join(" to ")}\n` : ""}\n`
    + (po ? "Kindly confirm the order and share the expected dispatch dates." : kind === "quotation" ? "We look forward to your confirmation." : "Kindly confirm receipt and arrange payment as per the agreed terms.")
    + `\n\nWarm regards,\nCarbon King FZCO\nDubai Silicon Oasis, Dubai, UAE` + (c.email ? "\nEmail: " + c.email : "") + (c.phone ? "\nTel: " + c.phone : "");
  $("emailModal").classList.add("open");
}
function copyEmail() { navigator.clipboard.writeText(val("emailBody")).then(() => toast("Copied"), () => toast("Copy failed. Select the text and copy it.", true)); }
function sendEmail() {
  const q = new URLSearchParams({ view: "cm", fs: "1", to: val("emailTo"), su: val("emailSubject"), body: val("emailBody") });
  closeModals(); makePDF("https://mail.google.com/mail/?" + q);
}

// ── Payment receipt (not recorded) ─────────────────────────────────────────
function openReceipt() {
  if (firstProblem(2)) return;
  $("rcDate").value = todayISO(); $("rcRef").value = ""; $("rcEarlier").value = ""; $("rcAmount").value = L.linesTotal(goodsRows).toFixed(2);
  $("rcNote").textContent = `Total of ${val("invNo")}: ${Docs.cash(L.linesTotal(goodsRows), val("currency"))}. Change the amount for a part payment.`;
  $("receiptModal").classList.add("open");
}
function makeReceipt() {
  const p = { date: val("rcDate"), amount: L.round2(L.num(val("rcAmount"))), earlier: L.round2(L.num(val("rcEarlier"))), ref: val("rcRef") };
  if (!p.date || p.amount <= 0 || p.earlier < 0) { toast("Enter the date and the amount received", true); return; }
  if (p.amount + p.earlier > L.linesTotal(goodsRows) + .005) { toast("That is more than the invoice total", true); return; }
  const w = openWindow(); if (!w) return;
  w.location = blobURL(Docs.receipt(formData(), p, settings, opts({ print: true }))); closeModals();
}

// ── Records ────────────────────────────────────────────────────────────────
let records = [];
// Printing the same document again doesn't add a row; a changed one does.
const recKey = (k, no) => k + "|" + no;
function markSaved(key, json) { const m = store.get("saved", {}); delete m[key]; if (json) m[key] = json; const ks = Object.keys(m); ks.slice(0, Math.max(0, ks.length - 100)).forEach(k => delete m[k]); store.set("saved", m); }
async function saveRecord() {
  const d = formState(), key = recKey(kind, d.invNo), fp = hash(JSON.stringify(d));
  if (store.get("saved", {})[key] === fp) return;
  await DocStore.insert({ docType: kind, invNo: d.invNo, invDate: d.invDate, buyer: d.buyerName.trim(), amount: L.linesTotal(goodsRows), currency: d.currency, pol: port("pol"), pod: port("pod"), items: goodsRows.filter(r => !L.isCharge(r)).length }, d);
  markSaved(key, fp);
}
function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(16); }

async function showRecords() {
  $("recModal").classList.add("open"); $("recCount").textContent = ""; $("recBody").innerHTML = '<div class="rec-empty">Loading…</div>';
  try { records = await DocStore.list(); drawRecords(); } catch (e) { $("recBody").innerHTML = `<div class="rec-empty">${esc(e.message)}</div>`; }
}
const when = iso => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
function drawRecords() {
  $("recCount").textContent = records.length + " record" + (records.length === 1 ? "" : "s");
  $("recBody").innerHTML = !records.length ? '<div class="rec-empty">No records yet. Every invoice, proforma, quotation and purchase order you download is listed here.</div>'
    : `<table class="rec-table"><thead><tr><th>Number</th><th>Date</th><th>Type</th><th>Buyer / Supplier</th><th style="text-align:right">Amount</th><th>Loading</th><th>Discharge</th><th>Saved</th><th>By</th><th></th></tr></thead><tbody>`
    + records.map(r => `<tr><td class="td-no">${esc(r.invNo)}</td><td style="white-space:nowrap">${esc(r.invDate.split("-").reverse().join("."))}</td><td><span class="td-type ${esc(r.docType)}">${esc(r.docType)}</span></td><td>${esc(r.buyer)}</td><td class="td-amt">${esc(r.currency)} ${L.money(r.amount)}</td><td>${esc(r.pol || "—")}</td><td>${esc(r.pod || "—")}</td><td style="white-space:nowrap">${when(r.createdAt)}</td><td>${esc(r.createdBy)}</td>
      <td style="white-space:nowrap"><button class="td-load" onclick="loadRecord('${esc(r.id)}')" title="Load into the form" aria-label="Load">&#8635;</button>${r.mine ? `<button class="td-del" onclick="deleteRecord('${esc(r.id)}')" title="Delete" aria-label="Delete">&#10005;</button>` : ""}</td></tr>`).join("") + "</tbody></table>";
}
function loadRecord(id) {
  const r = records.find(x => x.id === id); restore(r.draft); paintPorts();
  markSaved(recKey(kind, r.invNo), hash(JSON.stringify(formState())));   // already recorded
  closeModals(); show(0); toast("Loaded " + r.invNo);
}
async function deleteRecord(id) {
  const r = records.find(x => x.id === id); if (!confirm(`Delete the record of ${r.invNo}? This cannot be undone.`)) return;
  try { if (!await DocStore.remove(id)) throw new Error("Only the person who created a record can delete it"); markSaved(recKey(r.docType, r.invNo)); records = records.filter(x => x.id !== id); drawRecords(); } catch (e) { toast(e.message, true); }
}
async function clearMine() {
  const n = records.filter(r => r.mine).length; if (!n) { toast("You have no records of your own", true); return; }
  if (!confirm(`Delete all ${n} record(s) you created? Other people's are kept. This cannot be undone.`)) return;
  try { await DocStore.removeAllMine(); store.set("saved", {}); records = records.filter(r => !r.mine); drawRecords(); } catch (e) { toast(e.message, true); }
}
function exportRows() {
  // A leading = + - @ would run as a formula in Excel.
  const safe = v => typeof v === "string" && /^[=+\-@]/.test(v) ? "'" + v : v;
  return [["Number", "Date", "Type", "Buyer / Supplier", "Amount", "Currency", "Port of Loading", "Port of Discharge", "Items", "Saved", "By"],
    ...records.map(r => [r.invNo, r.invDate, r.docType, r.buyer, r.amount, r.currency, r.pol, r.pod, r.items, when(r.createdAt), r.createdBy].map(safe))];
}
const exportName = ext => `CKFZCO_Records_${todayISO()}.${ext}`;
function exportCSV() {
  if (!records.length) { toast("No records to export", true); return; }
  const csv = "\ufeff" + exportRows().map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = exportName("csv"); a.click();
}
function exportExcel() {
  if (!records.length) { toast("No records to export", true); return; }
  const ws = XLSX.utils.aoa_to_sheet(exportRows()); ws["!cols"] = [24, 12, 11, 30, 14, 9, 24, 24, 7, 20, 26].map(wch => ({ wch }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Records"); XLSX.writeFile(wb, exportName("xlsx"));
}

// ── Login ──────────────────────────────────────────────────────────────────
function authMsg(t, bad) { $("authMsg").textContent = t; $("authMsg").className = "auth-msg" + (bad ? " err" : ""); }
$("authForm").addEventListener("submit", async e => {
  e.preventDefault(); $("authBtn").disabled = true;
  try { await DocStore.sendLoginCode(val("authEmail")); authMsg("Check your inbox and enter the code."); }
  catch (x) { authMsg(/signups not allowed|not found/i.test(x.message) ? "This email has no account. Ask the admin to add you." : x.message, true); }
  finally { $("authBtn").disabled = false; $("authCodeForm").hidden = false; $("authCode").focus(); }   // an earlier code may still work
});
$("authCodeForm").addEventListener("submit", async e => {
  e.preventDefault(); $("authCodeBtn").disabled = true;
  try { await DocStore.verifyCode(val("authEmail"), val("authCode")); await start(); } catch (x) { authMsg(x.message, true); } finally { $("authCodeBtn").disabled = false; }
});
async function start() {
  try {
    const me = await DocStore.session();
    if (!me) { authMsg(""); return; }
    settings = await DocStore.settings();
    $("navUser").textContent = me.email; $("authGate").classList.add("off");
    suggestNumber(); refresh();
  } catch (e) { authMsg(e.message, true); }
}

fields(".brand").forEach(el => { el.innerHTML = WORDMARK; });
$("invDate").value = $("ltrDate").value = todayISO();
$("ltrRef").value = `CKFZCO/LTR/${todayISO().slice(0, 4)}/001`;
drawBook(); drawGoods(); drawPack(); setKind("invoice"); start();
