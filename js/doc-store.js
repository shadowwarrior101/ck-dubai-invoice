// Login, private settings and records (Supabase). Who can see what is decided
// by row-level security in supabase/migrations, never by this file.
(function (root) {
  const cfg = root.CKD_CONFIG;
  // Own storage key: other sites on the same github.io address keep their own login.
  const sb = cfg.supabaseUrl
    ? root.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { storageKey: "ckd-auth" } })
    : null;
  let me = null; // { id, email }

  function fail(prefix, error) {
    console.error(prefix, error);
    throw new Error(prefix + ": " + (error && error.message ? error.message : error));
  }

  // DB row -> the record shape used by the Records window and exports.
  function toRecord(r) {
    return {
      id: r.id, createdAt: r.created_at, docType: r.doc_type, invNo: r.doc_no,
      invDate: r.doc_date || "", buyer: r.party_name, amount: Number(r.amount),
      currency: r.currency, pol: r.pol || "", pod: r.pod || "", items: r.items,
      draft: r.data, createdBy: r.created_by_email, mine: !!me && r.created_by === me.id,
    };
  }

  // Resolves with { id, email } for an allowed user, null when signed out.
  async function session() {
    if (!sb) throw new Error("The database is not connected yet (js/config.js)");
    const { data } = await sb.auth.getSession();
    const user = data.session && data.session.user;
    if (!user) return null;
    const { data: allowed, error } = await sb.rpc("ckd_allowed");
    if (error) fail("Could not check your access", error);
    if (!allowed) {
      await sb.auth.signOut({ scope: "local" });
      throw new Error(user.email + " is not allowed to use this site");
    }
    me = { id: user.id, email: user.email };
    return me;
  }

  async function sendLoginCode(email) {
    if (!sb) throw new Error("The database is not connected yet (js/config.js)");
    const { error } = await sb.auth.signInWithOtp({
      email: String(email).trim(),
      // Accounts are created by the admin, never from this page.
      options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
    });
    if (error) fail("Could not send the login email", error);
  }

  async function verifyCode(email, code) {
    const { error } = await sb.auth.verifyOtp({
      email: String(email).trim(), token: String(code).trim(), type: "email",
    });
    if (error) fail("Could not log in with that code", error);
  }

  async function signOut() {
    await sb.auth.signOut({ scope: "local" });
    location.reload();
  }

  // { banks: [...], stamp: "data:image/png;base64,…", contact: {...} }
  async function settings() {
    const { data, error } = await sb.from("ckd_settings").select("key,value");
    if (error) fail("Could not load bank details", error);
    return Object.fromEntries(data.map(r => [r.key, r.value]));
  }

  async function list() {
    const rows = [];
    for (let from = 0; ; from += 1000) {          // the API returns at most 1000 rows a time
      const { data, error } = await sb.from("ckd_documents").select("*")
        .order("created_at", { ascending: false }).range(from, from + 999);
      if (error) fail("Could not load records", error);
      rows.push(...data);
      if (data.length < 1000) break;
    }
    return rows.map(toRecord);
  }

  async function insert(rec, draft) {
    const { error } = await sb.from("ckd_documents").insert({
      doc_type: rec.docType, doc_no: rec.invNo, doc_date: rec.invDate, party_name: rec.buyer,
      amount: rec.amount, currency: rec.currency, pol: rec.pol || null, pod: rec.pod || null,
      items: rec.items, data: draft,
    });
    if (!error) return;
    // Number rules in ckd_documents_check(): the message is written for the user.
    if (/^CKD\d\d$/.test(error.code || "")) throw new Error(error.message);
    fail("Could not save the record", error);
  }

  async function remove(id) {
    const { error, count } = await sb.from("ckd_documents").delete({ count: "exact" }).eq("id", id);
    if (error) fail("Could not delete the record", error);
    return count || 0;
  }
  async function removeAllMine() {
    const { error } = await sb.from("ckd_documents").delete().eq("created_by", me.id);
    if (error) fail("Could not delete records", error);
  }

  async function maxSeq(docType, prefix, year) {
    const { data, error } = await sb.rpc("ckd_max_seq", { p_doc_type: docType, p_prefix: prefix, p_year: year });
    if (error) fail("Could not get the next number", error);
    return data || 0;
  }

  // Every number recorded for a type that starts with prefix.
  async function numbers(docType, prefix) {
    const { data, error } = await sb.from("ckd_documents").select("doc_no").eq("doc_type", docType).like("doc_no", prefix + "%");
    if (error) fail("Could not get the next number", error);
    return data.map(r => r.doc_no);
  }

  root.DocStore = { session, sendLoginCode, verifyCode, signOut, settings, list, insert, remove, removeAllMine, maxSeq, numbers, me: () => me };
})(this);
