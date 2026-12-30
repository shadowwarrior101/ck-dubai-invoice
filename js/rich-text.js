// Letter editor: toolbar, and clean-up of letter HTML coming back from drafts.
// Keeps only the formatting the editor itself produces. DOMParser is inert:
// nothing in the parsed text loads or runs.
const RTE_TAGS = new Set(['B','STRONG','I','EM','U','BR','DIV','P','SPAN','FONT']);
const RTE_DROP = new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','TEMPLATE','NOSCRIPT']);
const RTE_STYLES = ['font-size','color','text-align','font-weight','font-style','text-decoration'];
function sanitizeRichText(html) {
  const src = new DOMParser().parseFromString('<body>'+String(html||''), 'text/html').body;
  const walk = (from, to) => {
    for (const ch of from.childNodes) {
      if (ch.nodeType === Node.TEXT_NODE) { to.appendChild(document.createTextNode(ch.textContent)); continue; }
      if (ch.nodeType !== Node.ELEMENT_NODE || RTE_DROP.has(ch.tagName)) continue;
      if (!RTE_TAGS.has(ch.tagName)) { walk(ch, to); continue; }   // unwrap, keep the text
      const el = document.createElement(ch.tagName);
      for (const prop of RTE_STYLES) {
        const val = ch.style.getPropertyValue(prop);
        if (val && !/url\(|expression/i.test(val)) el.style.setProperty(prop, val);
      }
      const color = ch.tagName === 'FONT' && ch.getAttribute('color');
      if (color && /^(#[0-9a-f]{3,8}|[a-z]+|rgb\([\d\s,.%]+\))$/i.test(color)) el.setAttribute('color', color);
      to.appendChild(el);
      walk(ch, el);
    }
  };
  const out = document.createElement('div');
  walk(src, out);
  return out.innerHTML;
}

// Sanitised letter body; "" when nothing has been written.
function letterBodyHTML() {
  const el = document.getElementById("ltrBody");
  return el.textContent.trim() ? sanitizeRichText(el.innerHTML).trim() : "";
}

(function () {
  const ed = document.getElementById("ltrBody");
  let range = null;
  const keep = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
  const back = () => { if (!range) return false; const s = getSelection(); s.removeAllRanges(); s.addRange(range); return true; };
  ["mouseup", "keyup", "blur"].forEach(e => ed.addEventListener(e, keep));
  document.querySelectorAll(".rte-btn").forEach(b => b.addEventListener("mousedown", e => { e.preventDefault(); document.execCommand(b.dataset.cmd); }));
  document.getElementById("rteColor").addEventListener("change", e => { if (back()) document.execCommand("foreColor", false, e.target.value); });
  document.getElementById("rteSize").addEventListener("change", e => {
    const pt = e.target.value; e.target.value = "";
    if (!pt || !back() || range.collapsed) return;
    const span = document.createElement("span");
    span.style.fontSize = pt + "pt";
    span.appendChild(range.extractContents());
    range.insertNode(span);
  });
  // Paste as plain text: formatting from other apps would not survive clean-up.
  ed.addEventListener("paste", e => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); });
})();
