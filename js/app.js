/* CSL Resultater – brukergrensesnitt */
(() => {
  const S = {
    db: null, sb: null, session: null, dl: null, canWrite: false, login: false, loginMode: "in", loginSent: "", loginEmail: "", admins: null, ready: false, slow: false, offline: false,
    leagues: [], lid: null, drivers: [], results: {}, unsubs: [],
    tab: "standings", stMode: "all", resMode: "all", sel: null,
    imp: { round: 1, race: null, parsed: null, sess: 0, saved: [], file: "", err: "", paste: false, busy: false },
    draft: null, draftFor: null, confirm: null, newLeague: false, q: "", pending: false, busy: "",
    // protester: protests = null betyr at tabellene ikke finnes i databasen ennå
    protests: null, pevents: [], canSteward: false, stewards: null, quota: {},
    pv: { mode: "list", id: null, f: { rid: "", no: "", drv: "", st: "" } }, pf: null, dec: null, reply: null,
  };
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const league = () => S.leagues.find((l) => l.id === S.lid) || null;
  const driverMap = () => new Map(S.drivers.map((d) => [CORE.norm(d.name), d]));
  const raceLabel = (L, key) => { const r = (L.races || []).find((x) => x.key === key); return r ? r.label : key; };
  const raceShort = (L, key) => { const r = (L.races || []).find((x) => x.key === key); return r ? r.short || r.label : key; };
  const trackOf = (L, n) => ((L.rounds || [])[n - 1] || {}).track || "Runde " + n;
  const logoOf = (L) => (L && L.logo) || CSL_LOGO;
  /** «Runde» som i lap (ikke round): skrives direkte på riktig språk, fordi ordet er tvetydig på norsk. */
  const LAP = I18N.lang === "en" ? "Lap" : "Runde", LAPS = I18N.lang === "en" ? "Laps" : "Runder";
  const fmtPts = (v) => (v == null || v === "" ? "" : Number.isInteger(+v) ? String(v) : String(v).replace(".", I18N.lang === "en" ? "." : ","));

  /* ---------------- toast ---------------- */
  let toastT;
  function toast(msg, kind) {
    const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(toastT); toastT = setTimeout(() => (t.className = "toast"), 4200);
  }
  async function write(fn, okMsg) {
    try { await fn(); if (okMsg) toast(okMsg); return true; }
    catch (e) {
      const c = e && e.code;
      if (c === "invalid_argument" && S.canWrite) { toast("Du har bare lesetilgang til denne ligaen.", "err"); S.canWrite = false; render(); }
      else if (c === "quota_exceeded") toast("Lagringen er full. Slett gamle ligaer eller resultater og prøv igjen.", "err");
      else toast("Kunne ikke lagre: " + ((e && e.message) || "ukjent feil"), "err");
      return false;
    }
  }

  /* ---------------- data ---------------- */
  function saveFile(filename, data) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    return Promise.resolve({ status: "saved" });
  }

  /** Skjulte ligaer (config.hidden) vises bare for arrangører, og for stewards når ligaen er testmiljø (config.test). */
  async function loadVisibleLeagues() { const all = await DATA.loadLeagues(); return S.canWrite ? all : all.filter((l) => !l.hidden || (S.canSteward && l.test)); }
  let reloadT = {};
  function scheduleReload(table) {
    clearTimeout(reloadT[table]);
    reloadT[table] = setTimeout(async () => {
      try {
        if (table === "drivers") S.allDrv = null;
        if (S.hall) { S.hall.stale = true; if (S.tab === "hall" && table !== "leagues") needHall(); }
        if (table === "leagues") { S.leagues = await loadVisibleLeagues(); if (!league()) pickLeague(); else softRender(); }
        else if (S.lid && table === "drivers") { S.drivers = await DATA.loadDrivers(S.lid); softRender(); }
        else if (S.lid && table === "results") { S.results = await DATA.loadResults(S.lid); softRender(); }
        else if (S.lid && table === "protests") { await loadProtestData(S.lid); softRender(); }
      } catch (e) {}
    }, 250);
  }

  async function loadProtestData(lid) {
    const [p, ev] = await Promise.all([DATA.loadProtests(lid), DATA.loadEvents(lid)]);
    if (S.lid !== lid) return;
    S.protests = p; S.pevents = ev; S.quota = {}; S.protestsLoaded = true;
    if (S.canSteward && !S.staff) S.staff = await DATA.staffNames().catch(() => new Map());
  }

  async function checkAdmin() {
    S.canWrite = S.session ? await DATA.isAdmin() : false;
    S.canSteward = S.session ? await DATA.isSteward() : false;
    S.admins = null; S.stewards = null; S.accounts = null; S.staff = null; S.dc = null; S.dIds = null; S.allDrv = null; S.allDrvFail = false;
    S.vup = null; S.videos = undefined; if (S.canWrite) purgeVideos();
    S.hall = null; S.hed = null; S.hallCfg = await DATA.hallConfig().catch(() => null);
    if (!S.canWrite && ["import", "setup", "admin"].includes(S.tab)) S.tab = "standings";
    try { S.leagues = await loadVisibleLeagues(); if (!league()) { pickLeague(); return; } } catch (e) {}
    if (S.lid) { try { await loadProtestData(S.lid); } catch (e) {} }
    render();
  }

  /* Lenke per liga: ?liga=<lenkenavn>&side=standings|resultater|protester|forere&sak=<nr> */
  const slugify = (t) => String(t || "").toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "o").replace(/å/g, "a")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  const leagueSlug = (l) => (l && (l.slug || slugify(l.name))) || (l && l.id) || "";
  const findLeague = (v) => { v = String(v || "").toLowerCase(); return v ? S.leagues.find((l) => leagueSlug(l) === v || l.id === v) || null : null; };
  const SIDE = { standings: "standings", kalender: "schedule", schedule: "schedule", resultater: "results", protester: "protests", forere: "drivers", "hall-of-fame": "hall" };
  const SIDE_OF = Object.fromEntries(Object.entries(SIDE).map(([k, v]) => [v, k]));
  function leagueUrl(l, side, sak) {
    const q = new URLSearchParams();
    if (side !== "hall-of-fame") q.set("liga", leagueSlug(l)); // Hall of Fame gjelder alle ligaene
    if (side && side !== "standings") q.set("side", side);
    if (sak) q.set("sak", sak);
    return location.origin + location.pathname + "?" + q.toString();
  }
  /** Holder adresselinjen i takt med liga, fane og sak, slik at den kan kopieres og deles. */
  function syncUrl() {
    if (!S.ready || S.login || S.newLeague || !S.urlOk) return;
    const L = league(); if (!L) return;
    const p = S.tab === "protests" && S.pv.mode === "case" ? (S.protests || []).find((x) => x.id === S.pv.id) : null;
    const want = leagueUrl(L, SIDE_OF[S.tab] || "", p ? p.no : "") + (I18N.lang === "en" ? "&lang=en" : "");
    if (location.href !== want && !location.hash) history.replaceState(null, "", want);
  }

  function pickLeague(fromUrl) {
    const remembered = store.get("csl.lid");
    const u = fromUrl && findLeague(fromUrl);
    if (fromUrl && !u) setTimeout(() => toast("Fant ingen liga som heter «" + fromUrl + "». Viser " + ((S.leagues.find((l) => l.id === remembered) || S.leagues[0] || {}).name || "første liga") + ".", "err"), 300);
    selectLeague(u ? u.id : S.leagues.find((l) => l.id === remembered) ? remembered : S.leagues[0] ? S.leagues[0].id : null);
  }

  async function init() {
    I18N.start();
    render();
    S.dl = { save: ({ filename, data }) => saveFile(filename, data) };
    const cfg = window.CSL_CONFIG || {};
    if (!window.supabase || !cfg.supabaseUrl || /DITT|YOUR/.test(cfg.supabaseUrl)) {
      S.ready = true; S.err = "Supabase er ikke satt opp ennå. Fyll inn adresse og nøkkel i js/config.js."; render(); return;
    }
    const slowT = setTimeout(() => { S.slow = true; render(); }, 10000);
    // Lenke fra e-post («Glemt passord?»): les adressen før Supabase fjerner den
    const urlInfo = new URLSearchParams((location.hash || "").replace(/^#/, "") + "&" + (location.search || "").replace(/^\?/, ""));
    let recovering = urlInfo.get("type") === "recovery";
    const linkErr = urlInfo.get("error_code") || urlInfo.get("error");
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    S.sb = sb;
    // Lytt med en gang: PASSWORD_RECOVERY sendes rett etter oppstart og går tapt hvis vi venter
    sb.auth.onAuthStateChange((ev, session) => {
      const was = S.session && S.session.user.id, now = session && session.user.id;
      S.session = session;
      if (ev === "PASSWORD_RECOVERY") { recovering = true; S.login = true; S.loginMode = "newpw"; if (S.ready) render(); return; }
      if (S.ready && was !== now) { S.login = false; S.loginSent = ""; checkAdmin(); }
    });
    if (linkErr) {
      setTimeout(() => toast(/expired/i.test(linkErr) ? "Lenken er utløpt eller allerede brukt. Be om en ny med «Glemt passord?»." : "Lenken virket ikke (" + linkErr + "). Be om en ny.", "err"), 300);
      history.replaceState(null, "", location.pathname);
      S.login = true; S.loginMode = "forgot";
    }
    DATA.init(sb, { onWrite: scheduleReload, cache: { leagues: () => S.leagues, results: () => S.results } });
    S.db = DATA.db;
    try {
      const { data } = await sb.auth.getSession(); S.session = data.session;
      if (S.session) { S.canWrite = await DATA.isAdmin(); S.canSteward = await DATA.isSteward(); }
      [S.leagues, S.hallCfg] = await Promise.all([loadVisibleLeagues(), DATA.hallConfig().catch(() => null)]);
    } catch (e) { clearTimeout(slowT); S.ready = true; S.err = "Ligadataene kan ikke leses akkurat nå (" + (e.message || e.code) + ")."; render(); return; }
    clearTimeout(slowT); S.slow = false; S.ready = true;
    if (S.canWrite) purgeVideos();
    if (recovering && S.session) { S.login = true; S.loginMode = "newpw"; }
    sb.channel("csl-endringer")
      .on("postgres_changes", { event: "*", schema: "public", table: "leagues" }, () => scheduleReload("leagues"))
      .on("postgres_changes", { event: "*", schema: "public", table: "drivers" }, () => scheduleReload("drivers"))
      .on("postgres_changes", { event: "*", schema: "public", table: "results" }, () => scheduleReload("results"))
      .on("postgres_changes", { event: "*", schema: "public", table: "protests" }, () => scheduleReload("protests"))
      .on("postgres_changes", { event: "*", schema: "public", table: "protest_events" }, () => scheduleReload("protests"))
      .subscribe();
    const qs = new URLSearchParams(location.search);
    const side = SIDE[(qs.get("side") || "").toLowerCase()];
    if (side) S.tab = side;
    if (side === "protests" && /^\d+$/.test(qs.get("sak") || "")) S.openNo = qs.get("sak");
    if (/^#protest/i.test(location.hash)) { S.tab = "protests"; S.pv.mode = "new"; S.pf = null; history.replaceState(null, "", location.pathname + location.search); }
    S.urlOk = true;
    pickLeague(qs.get("liga"));
  }

  async function selectLeague(id) {
    stopUpload();
    S.lid = id; S.drivers = []; S.results = {}; S.sel = null; S.draft = null; S.imp.parsed = null; S.confirm = null;
    S.protests = null; S.protestsLoaded = false; S.pevents = []; S.quota = {}; S.pv = { mode: S.pv.mode === "new" ? "new" : "list", id: null, f: { rid: "", no: "", drv: "", st: "" } }; S.dec = null; S.reply = null;
    if (id) store.set("csl.lid", id);
    render();
    if (id) {
      try {
        const [d, r] = await Promise.all([DATA.loadDrivers(id), DATA.loadResults(id)]);
        if (S.lid !== id) return;
        S.drivers = d; S.results = r; render();
      } catch (e) { toast("Kunne ikke hente ligaen: " + (e.message || ""), "err"); }
      try {
        await loadProtestData(id);
        if (S.lid === id) {
          const p = S.openNo && findCase(S.openNo); S.openNo = null;
          if (p) { S.tab = "protests"; S.pv.mode = "case"; S.pv.id = p.id; }
          render();
        }
      } catch (e) {}
    }
  }

  /* ---------------- render ---------------- */
  function softRender() {
    const a = document.activeElement;
    if (a && a.closest && a.closest("#view") && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { S.pending = true; return; }
    render();
  }
  document.addEventListener("focusout", () => setTimeout(() => {
    const a = document.activeElement;
    if (S.pending && !(a && a.closest && a.closest("#view") && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) { S.pending = false; render(); }
  }, 0));

  /** Holder tabelloverskriften synlig ved blaing. Tabeller som får plass i bredden, følger siden (fit).
      For brede tabeller må ha egen ramme for å kunne blas sidelengs, og får høyde etter skjermen (box). */
  function fitTables() {
    const top = $("header.top"); if (!top) return;
    document.documentElement.style.setProperty("--hdr", Math.floor(top.getBoundingClientRect().height + (parseFloat(getComputedStyle(top).top) || 0)) + "px");
    // Toppen med visning, søk og eksport står også fast (Hall of Fame, ikke på smale skjermer): tabelloverskriften legger seg under den
    const head = $("#view .viewhead.stick"), stuck = head && getComputedStyle(head).position === "sticky";
    document.documentElement.style.setProperty("--stk", (stuck ? Math.floor(head.getBoundingClientRect().height) : 0) + "px");
    document.querySelectorAll("#view .tablewrap:not(.short)").forEach((w) => {
      const x = w.scrollLeft, y = w.scrollTop;
      w.classList.remove("fit", "box");
      w.classList.add(w.scrollWidth > w.clientWidth + 1 ? "box" : "fit");
      // Litt luft eller tekst under rammen: gjør den så mye lavere at overskriften ikke glir under toppen nederst på siden
      const rest = Math.ceil(document.documentElement.scrollHeight - window.scrollY - w.getBoundingClientRect().bottom);
      w.style.setProperty("--rest", (rest > 20 && rest <= 140 ? rest : 20) + "px");
      if (x) w.scrollLeft = x; if (y) w.scrollTop = y;
    });
  }
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => fitTables()); ro.observe($("header.top")); ro.observe($("#view")); }
  const scrollKey = () => [S.tab, S.lid, S.sel, S.hallMode, S.stMode, S.resMode, !!S.drvAll, !!S.hed].join("|");

  function render() {
    const wraps = () => [...document.querySelectorAll("#view .tablewrap")];
    const pos = S.scrollKey === scrollKey() ? wraps().map((w) => [w.scrollLeft, w.scrollTop]) : [];
    renderView();
    fitTables();
    // Siden tegnes på nytt ved hvert trykk: behold hvor langt man har bladd i tabellen
    if (pos.length) wraps().forEach((w, i) => { if (pos[i]) { w.scrollLeft = pos[i][0]; w.scrollTop = pos[i][1]; } });
    S.scrollKey = scrollKey();
  }
  function renderView() {
    renderTop();
    const v = $("#view");
    const L = league();
    if (!S.ready) { v.innerHTML = `<div class="empty"><div class="spin"></div><p>Henter ligaer…</p>${S.slow ? "<p class='muted'>Får ikke kontakt med lagringen ennå. Siden prøver videre.</p>" : ""}</div>`; return; }
    if (S.login) { v.innerHTML = viewLogin(); return; }
    if (S.err) { v.innerHTML = `<div class="empty"><h2>Noe gikk galt</h2><p class="muted">${esc(S.err)}</p></div>`; return; }
    if (!L || S.newLeague) { v.innerHTML = viewNewLeague(); return; }
    if (S.tab === "protests" && S.protestsLoaded && !protestTab(L)) S.tab = "standings";
    if (S.tab === "hall" && !S.hallCfg) S.tab = "standings";
    const fn = { hall: viewHall, standings: viewStandings, schedule: viewSchedule, results: viewResults, protests: viewProtests, import: viewImport, drivers: viewDrivers, setup: viewSetup, admin: viewAdmin }[S.tab];
    v.innerHTML = (L.hidden && S.tab !== "hall" ? `<div class="status prov"><b>Skjult liga</b><span>${L.test ? "Testmiljø: bare arrangører og stewards ser denne ligaen." : "Bare arrangører ser denne ligaen."} Gjør den synlig under Oppsett liga → Serien → «Aktiv: synlig for alle».</span></div>` : "") + fn(L);
    if (S.tab === "import" || S.tab === "hall") bindDrop();
    syncUrl();
  }

  function renderTop() {
    const L = league();
    const opts = S.leagues.map((l) => `<option value="${esc(l.id)}" ${l.id === S.lid ? "selected" : ""}>${esc(l.name)}${l.hidden ? I18N.tr(l.test ? " (testmiljø)" : " (skjult)") : ""}</option>`).join("");
    $("#leaguebar").innerHTML = S.leagues.length
      ? `<label class="sr" for="leagueSel">Liga</label><select id="leagueSel" data-chg="league">${opts}</select>
         ${S.canWrite ? `<button class="btn ghost sm" data-act="newLeague">+ Ny liga</button>` : ""}` : "";
    const nOpen = L && protestsOn(L) ? S.protests.filter(isOpen).length : 0;
    const tabs = [["schedule", "Schedule"], ["standings", "Standings"], ["results", "Resultater"], ["protests", "Protester" + (nOpen ? ` <span class="tabn">${nOpen}</span>` : "")], ["import", "Importer"], ["drivers", "Førere"], ["setup", "Oppsett liga"], ["admin", "Admin"], ["hall", "Hall of Fame"]]
      .filter(([k]) => S.canWrite || !["import", "setup", "admin"].includes(k))
      .filter(([k]) => k !== "hall" || S.hallCfg)
      .filter(([k]) => k !== "protests" || (L && (protestTab(L) || (S.tab === "protests" && !S.protestsLoaded))));
    $("#tabs").innerHTML = L && !S.newLeague ? tabs.map(([k, t]) => `<button class="tab ${S.tab === k ? "on" : ""}" data-act="tab" data-v="${k}" aria-current="${S.tab === k ? "page" : "false"}">${t}</button>`).join("") : "";
    const em = S.session && S.session.user && S.session.user.email;
    const langSw = `<span class="langsw" data-notr role="group" aria-label="Språk / Language">${[["no", "NO", "Norsk"], ["en", "EN", "English"]].map(([k, t, n]) => `<button class="${I18N.lang === k ? "on" : ""}" data-act="lang" data-v="${k}" title="${n}" aria-pressed="${I18N.lang === k}">${t}</button>`).join("")}</span>`;
    $("#account").innerHTML = (S.canSteward ? relBell() : "") + langSw + (S.sb ? (em ? `<button class="who linkbtn inv" data-act="changePw" title="${esc(em)} – trykk for å bytte passord">${esc(em)}</button><button class="btn ghost sm" data-act="logout">Logg ut</button>`
      : `<button class="btn ghost sm" data-act="login">Logg inn</button>`) : "");
    const ro = $("#ro");
    ro.hidden = S.canWrite || !S.ready || !!S.err || S.login;
    if (!ro.hidden) ro.innerHTML = `<div class="wrap">${em
      ? `Du er logget inn som ${esc(em)}, men er ikke lagt til som arrangør. Be en arrangør legge deg til under Oppsett → Arrangører.`
      : `Du ser resultatene uten å være logget inn. Arrangører <button class="linkbtn inv" data-act="login">logger inn</button> for å importere og redigere.`}</div>`;
    if (!ro.hidden && em && S.canSteward) ro.hidden = true;
  }

  /* ---------------- innlogging ---------------- */
  function viewLogin() {
    const m = S.loginMode, busy = S.busy === "login" ? "disabled" : "";
    const email = `<label class="fld"><span>E-post</span><input id="loginEmail" type="email" required autocomplete="email" value="${esc(S.loginEmail)}" /></label>`;
    const cancel = `<button class="btn ghost" type="button" data-act="closeLogin">Avbryt</button>`;
    let body;
    if (m === "sent") body = `<p>Vi har sendt en lenke til <b>${esc(S.loginSent)}</b>. Trykk på lenken i e-posten for å velge nytt passord.</p>
      <p class="muted small">Finner du den ikke, sjekk søppelpost. Supabase sender bare noen få slike e-poster i timen.</p>
      <div class="row"><button class="btn ghost" data-act="loginMode" data-v="in">Tilbake til innlogging</button></div>`;
    else if (m === "newpw") body = `<p class="muted">Velg et nytt passord for ${esc((S.session && S.session.user.email) || "kontoen din")}.</p>
      <form data-form="newpw" class="stack"><label class="fld"><span>Nytt passord (minst 8 tegn)</span><input id="pw1" type="password" required minlength="8" autocomplete="new-password" /></label>
      <label class="fld"><span>Gjenta passordet</span><input id="pw2" type="password" required minlength="8" autocomplete="new-password" /></label>
      <div class="row"><button class="btn primary" type="submit" ${busy}>Lagre passord</button>${S.changePw ? cancel : ""}</div></form>`;
    else if (m === "up") body = `<p class="muted">Første gang? Lag et passord for e-postadressen din. Du får tilgang når en arrangør har lagt deg til som arrangør eller steward under Oppsett.</p>
      <form data-form="signup" class="stack">${email}
      <label class="fld"><span>Velg passord (minst 8 tegn)</span><input id="pw1" type="password" required minlength="8" autocomplete="new-password" /></label>
      <label class="fld"><span>Gjenta passordet</span><input id="pw2" type="password" required minlength="8" autocomplete="new-password" /></label>
      <div class="row"><button class="btn primary" type="submit" ${busy}>Opprett konto</button>${cancel}</div></form>
      <p class="small">Har du allerede konto? <button class="linkbtn" data-act="loginMode" data-v="in">Logg inn</button></p>`;
    else if (m === "forgot") body = `<p class="muted">Skriv e-postadressen din, så sender vi en lenke der du kan velge nytt passord.</p>
      <form data-form="forgot" class="stack">${email}<div class="row"><button class="btn primary" type="submit" ${busy}>Send lenke</button>
      <button class="btn ghost" type="button" data-act="loginMode" data-v="in">Tilbake</button></div></form>`;
    else body = `<p class="muted">For arrangører og stewards. Alle kan se standings og resultater, og sende inn protester, uten å logge inn.</p>
      <form data-form="login" class="stack">${email}
      <label class="fld"><span>Passord</span><input id="loginPw" type="password" required autocomplete="current-password" /></label>
      <div class="row"><button class="btn primary" type="submit" ${busy}>Logg inn</button>${cancel}</div></form>
      <p class="small"><button class="linkbtn" data-act="loginMode" data-v="up">Første gang? Lag passord</button> ·<button class="linkbtn" data-act="loginMode" data-v="forgot">Glemt passord?</button></p>`;
    const title = { up: "Lag passord", forgot: "Glemt passord", sent: "Sjekk e-posten", newpw: "Nytt passord" }[m] || "Logg inn";
    return `<section class="panel narrow"><h2>${title}</h2>${body}</section>`;
  }

  /* ---------------- ny liga ---------------- */
  function viewNewLeague() {
    if (!S.canWrite) return `<div class="empty"><h2>Ingen ligaer ennå</h2><p class="muted">Arrangørene har ikke satt opp en liga her ennå.</p></div>`;
    const L = league();
    return `<section class="panel narrow">
      <h2>Ny liga</h2>
      <p class="muted">Starter med CSL-oppsettet: 6 runder med Heat og Feature, poeng 60-54-49-45-42-39-37-35-33-31 og videre ned, og egen tabell for Division 2. Alt kan endres under Oppsett.</p>
      <form data-form="newLeague" class="stack">
        <label class="fld"><span>Navn på serien</span><input id="nlName" required maxlength="80" value="CSL GT3 Double Sprint" /></label>
        ${L ? `<label class="chk"><input type="checkbox" id="nlCopy" checked /> Kopier oppsettet fra «${esc(L.name)}» (runder, poeng, logo), uten førere og resultater</label>` : ""}
        <div class="row"><button class="btn primary" type="submit">Opprett liga</button>
        ${L ? `<button class="btn ghost" type="button" data-act="cancelNew">Avbryt</button>` : ""}</div>
      </form></section>`;
  }

  /* ---------------- standings ---------------- */
  /** Klubb per fører (normalisert navn): lagret i league.clubs, ellers fra resultatfilen. */
  function clubMap(L) {
    const saved = L.clubs || {}, m = new Map();
    const put = (name, cust, file) => { const k = CORE.norm(name); const c = saved[CORE.clubKey(cust, name)] || saved[CORE.clubKey(null, name)] || file || "";
      if (c && (!m.has(k) || saved[CORE.clubKey(cust, name)])) m.set(k, c); };
    Object.values(S.results).forEach((res) => (res.rows || []).forEach((r) => put(r.name, r.cust, r.club)));
    S.drivers.forEach((d) => put(d.name, d.cust, ""));
    return m;
  }

  function standingsModel(L, mode) {
    const st = CORE.computeStandings(L, S.results, S.drivers, mode, pensByRid());
    const keys = st.keys;
    const columns = [{ label: "Pos", w: 44, align: "c", bold: true }, { label: "Driver", w: 210, align: "l", bold: true }];
    if (mode === "all" && L.d2 && L.d2.enabled) columns.push({ label: "Div", w: 40, align: "c" });
    keys.forEach((k) => columns.push({ label: k.label, w: 50, align: "c" }));
    const bCol = st.bonus.on && (st.bonus.done || st.bonus.per !== "season");
    if (bCol) columns.push({ label: "Bonus", w: 50, align: "c" });
    columns.push({ label: "Total", w: 66, align: "r", bold: true });
    const lead = columns.length - keys.length - (bCol ? 2 : 1);
    const groups = [{ label: "", span: lead }];
    (L.rounds || []).forEach((rd, i) => groups.push({ label: rd.track || "Round " + (i + 1), span: (L.races || []).length }));
    groups.push({ label: "", span: bCol ? 2 : 1 });
    const rows = [], styles = [];
    st.rows.forEach((r) => {
      const row = [r.pos, r.name];
      const sty = [{}, {}];
      if (mode === "all" && L.d2 && L.d2.enabled) { row.push(r.div || ""); sty.push({}); }
      keys.forEach((k) => {
        const c = r.cells[k.id];
        row.push(c ? (c.dq ? "DSQ" : c.zero ? fmtPtsNum(c.pts) : fmtPtsNum(c.pts)) : "");
        sty.push(c ? { rank: c.dq ? null : c.rank <= 3 ? c.rank : null, muted: !!c.dropped } : {});
      });
      if (bCol) { row.push(r.bonus ? fmtPtsNum(r.bonus) : ""); sty.push({}); }
      row.push(fmtPtsNum(r.total)); sty.push({ bold: true });
      rows.push(row); styles.push(sty);
    });
    const d2n = (L.d2 && L.d2.name) || "Division 2";
    const best = +L.bestOf || 0;
    return { st, title: `${L.name} Standings${mode === "d2" ? " – " + d2n : ""}`, sheet: mode === "d2" ? "Standings " + d2n : "Standings",
             columns, groups, rows, styles,
             note: best > 0 ? `Best ${best} results count. Struck-out results are dropped.` : "" };
  }
  const fmtPtsNum = (v) => (v == null ? "" : Math.round(v * 100) / 100);

  function viewStandings(L) {
    const mode = L.d2 && L.d2.enabled ? S.stMode : "all";
    const m = standingsModel(L, mode);
    const d2n = (L.d2 && L.d2.name) || "Division 2";
    const nRes = Object.keys(S.results).length;
    const seg = L.d2 && L.d2.enabled ? `<div class="seg" role="group" aria-label="Tabell">
        <button class="${mode === "all" ? "on" : ""}" data-act="stMode" data-v="all">Totalt</button>
        <button class="${mode === "d2" ? "on" : ""}" data-act="stMode" data-v="d2">${esc(d2n)}</button></div>` : "";
    const head = `<div class="viewhead"><div><h2>${esc(m.title)}</h2>
      <p class="muted">${nRes} av ${CORE.raceKeys(L).length} løp kjørt<span>${+L.bestOf ? ` · beste ${+L.bestOf} teller` : " · alle løp teller"}</span>${m.st.bonus.on ? `<span> · ${fmtPts(m.st.bonus.pts)} bonuspoeng ${m.st.bonus.per === "race" ? "per løp" : m.st.bonus.per === "round" ? "per runde" : ""} for samme bil i alle løp man kjører${m.st.bonus.min ? ` (minst ${m.st.bonus.min} løp)` : ""}${m.st.bonus.per !== "season" ? ", fra andre runde man kjører (lagt til)" : m.st.bonus.done ? " (lagt til)" : ", gis når alle løp er kjørt"}</span>` : ""}</p></div>
      <div class="tools">${viewSeg("st")}${seg}${exportBar("st")}</div></div>`;
    if (!m.st.rows.length) return head + `<div class="empty"><h3>Ingen resultater ennå</h3><p class="muted">Standings fylles ut så snart første løp er importert.</p>
      ${S.canWrite ? `<button class="btn primary" data-act="tab" data-v="import">Importer første løp</button>` : ""}</div>`;
    const keys = m.st.keys;
    const nRace = (L.races || []).length;
    const sty = ["A", "B", "C"].includes(L.stStyle) ? L.stStyle : "";
    const rc = (k, i) => " r" + ((k.round - 1) % 2) + (i % nRace === 0 ? " rs" : " ls");
    const thG = (L.rounds || []).map((rd, i) => `<th colspan="${nRace}" class="grp r${i % 2}">${esc(rd.track || "Runde " + (i + 1))}</th>`).join("");
    const thR = keys.map((k, i) => `<th class="num${rc(k, i)}">${esc(k.label)}</th>`).join("");
    const divCol = mode === "all" && L.d2 && L.d2.enabled;
    const pOn = protestsOn(L);
    const open = pOn ? S.protests.filter(isOpen) : [];
    const decided = pOn ? S.protests.filter((p) => isDone(p) && p.decision && ["pen", "warn"].includes(p.decision.outcome)) : [];
    const penCount = (key) => decided.flatMap((p) => decDrivers(p).filter((w) => CORE.norm(w.name) === key).map((w) => ({ p, o: w.outcome })));
    const cbOn = m.st.bonus.on;
    const carCell = (r) => {
      const c = r.car; if (!c) return "";
      if (c.state === "won") return `<span class="cbs won" title="Samme bil i alle løp: ${esc(c.car)}">+${fmtPts(r.bonus)}</span>`;
      const msg = c.state === "ok" ? `${r.name}: samme bil i alle løp så langt (${c.car}), ${c.n} løp kjørt${c.need ? `, trenger ${c.need} til` : ""}` : `${r.name}: ${c.why || "mistet bonusen"}`;
      return `<button class="cbs ${c.state}" data-act="cbWhy" data-msg="${esc(msg)}" title="${esc(msg)}">${c.state === "ok" ? (r.bonus ? "+" + fmtPts(r.bonus) : "Ligger an") : "Mistet"}</button>`;
    };
    const clubs = clubMap(L), clubCol = false;
    const body = m.st.rows.map((r) => {
      const pc = penCount(r.key);
      const nPen = pc.filter((x) => x.o === "pen").length, nWarn = pc.length - nPen;
      return `<tr>
        <td class="pos">${r.pos}</td><td class="name">${esc(r.name)}</td>${clubCol ? `<td class="club">${esc(clubs.get(r.key) || clubs.get(CORE.norm(r.name)) || "")}</td>` : ""}${divCol ? `<td class="num"><span class="div d${r.div || 1}">${r.div || 1}</span></td>` : ""}
        ${keys.map((k, i) => { const c = r.cells[k.id]; if (!c) return `<td class="num${rc(k, i)}"></td>`;
          const pp = c.pp || [];
          const op = open.filter((p) => p.round + "" === k.round + "" && p.race === k.race && isAccused(p, r.key));
          const cls = [rc(k, i).trim(), c.dq ? "dsq" : c.rank <= 3 ? "p" + c.rank : "", c.dropped ? "drop" : "", pp.length ? "cellmark" : "", op.length ? "cellopen" : ""].join(" ");
          const tip = [c.dq ? "Diskvalifisert" : c.rank ? c.rank + ". plass" : "", ...pp.map((x) => penShort(x) + " · Sak #" + x.case), ...op.map((p) => "Protest til behandling · Sak #" + p.no)].filter(Boolean).join("\n");
          const inner = c.dq ? "DSQ" : fmtPts(c.pts);
          const caseNo = pp.length ? pp[0].case : op.length ? op[0].no : null;
          return `<td class="num ${cls}" title="${esc(tip)}">${caseNo ? `<button class="cellbtn" data-act="openCase" data-no="${caseNo}" aria-label="${esc(tip)}">${inner}</button>` : inner}</td>`; }).join("")}
        ${pOn ? `<td class="num">${pc.length ? `<button class="linkbtn sm" data-act="pFilterDrv" data-name="${esc(r.name)}" title="${nPen} straff, ${nWarn} advarsel">${nPen ? nPen : ""}${nWarn ? ` <span class="badge">${nWarn} adv.</span>` : ""}</button>` : `<span class="muted">–</span>`}</td>` : ""}
        ${cbOn ? `<td class="num">${carCell(r)}</td>` : ""}<td class="num tot">${fmtPts(r.total)}</td></tr>`; }).join("");
    const banner = open.length ? `<div class="status prov"><b>Foreløpig</b><span>${open.length === 1 ? "1 protest er" : open.length + " protester er"} til behandling (${open.map((p) => caseLink(p.no)).join(", ")}). Standings blir endelige når sakene er avgjort.</span></div>` : "";
    const seasonTab = decided.length ? `<section class="panel" style="margin-top:14px"><div class="viewhead" style="margin-bottom:6px"><h3 style="margin:0">Straffer og advarsler i sesongen</h3><span class="muted small">Alle avgjørelser med lenke til saken</span></div>
      <div class="tablewrap"><table class="grid pentab"><thead><tr><th>Løp</th><th>Sak</th><th>Fører</th><th>Straff</th><th>Hendelse</th><th>Avgjort</th></tr></thead><tbody>
      ${decided.slice().sort((a, b) => b.round - a.round || b.no - a.no).flatMap((p) => decDrivers(p).map((w) => [p, w])).map(([p, w]) => `<tr><td>R${p.round} ${esc(raceLabel(L, p.race))}</td><td>${caseLink(p.no, "#" + p.no)}</td>
        <td class="name">${esc(w.name)}</td><td>${itemPill(w)}${w.outcome === "pen" && !p.decision.apply ? ` <span class="muted small">ikke i resultatet</span>` : ""}</td>
        <td class="muted">${esc(p.kind || "")}</td><td class="muted">${fmtDate(p.decision.at)}</td></tr>`).join("")}</tbody></table></div></section>` : "";
    if (viewMode("st") === "compact") return head + banner + stCompact(L, m, keys, { pOn, open, penCount, carCell, cbOn, divCol }) + seasonTab;
    return head + banner + `<div class="tablewrap${sty ? " sty-" + sty : ""}"><table class="grid st">
      <thead><tr><th rowspan="2" class="pos stk">Pos</th><th rowspan="2" class="name stk">Fører</th>${clubCol ? `<th rowspan="2" class="club">Klubb</th>` : ""}${divCol ? `<th rowspan="2" class="num">Div</th>` : ""}${thG}${pOn ? `<th rowspan="2" class="num" title="Straffer og advarsler fra protestsaker">Straff</th>` : ""}${cbOn ? `<th rowspan="2" class="num" title="Bonus for samme bil i alle løp">Fast bil</th>` : ""}<th rowspan="2" class="num tot">Total</th></tr><tr>${thR}</tr></thead>
      <tbody>${body}</tbody></table></div>
      <p class="legend"><span class="sw p1"></span>1. plass <span class="sw p2"></span>2. plass <span class="sw p3"></span>3. plass i løpet${+L.bestOf ? ` <span class="drop">00</span> ikke tellende` : ""}${pOn ? ` · <span class="cellmark demo">00</span> poeng endret av straff (trykk for sak) · <span class="cellopen demo">00</span> protest til behandling` : ""}${cbOn ? ` · Fast bil: <span class="cbs ok">Ligger an</span> samme bil i alle løp så langt, <span class="cbs lost">Mistet</span> byttet bil (hold over eller trykk for å se hvorfor)` : ""}</p>${seasonTab}`;
  }

  /** Kompakt standings: plass, fører, avstand til lederen og poeng. Trykk på en fører for poeng per løp, straffer og fast bil. */
  function stCompact(L, m, keys, o) {
    const lead = m.st.rows.length ? m.st.rows[0].total : 0;
    const openSet = S.stOpen || new Set();
    const rows = m.st.rows.map((r) => {
      const isOpenRow = openSet.has(r.key);
      const behind = lead - r.total;
      let det = "";
      if (isOpenRow) {
        const byRound = new Map();
        keys.forEach((k) => { const c = r.cells[k.id]; if (!c) return; (byRound.get(k.round) || byRound.set(k.round, []).get(k.round)).push([k, c]); });
        const rounds = [...byRound.entries()].map(([n, list]) => `<div class="stdr"><b>R${n} ${esc(trackOf(L, n))}</b> ${list.map(([k, c]) => {
          const pp = c.pp || [], op = o.open.filter((p) => p.round + "" === k.round + "" && p.race === k.race && isAccused(p, r.key));
          const caseNo = pp.length ? pp[0].case : op.length ? op[0].no : null;
          const cls = ["stdp", c.dq ? "dsq" : c.rank <= 3 ? "p" + c.rank : "", c.dropped ? "drop" : "", pp.length ? "cellmark" : "", op.length ? "cellopen" : ""].join(" ");
          const inner = `${esc(k.label)} <b>${c.dq ? "DSQ" : fmtPts(c.pts)}</b>`;
          return caseNo ? `<button class="${cls}" data-act="openCase" data-no="${caseNo}">${inner}</button>` : `<span class="${cls}">${inner}</span>`; }).join("")}</div>`).join("");
        const pc = o.pOn ? o.penCount(r.key) : [];
        const nPen = pc.filter((x) => x.o === "pen").length, nWarn = pc.length - nPen;
        det = `<tr class="stdet"><td colspan="4">${rounds || `<span class="muted">Ingen løp kjørt.</span>`}
          ${o.divCol ? `<div class="stdr">Divisjon <span class="div d${r.div || 1}">${r.div || 1}</span></div>` : ""}
          ${pc.length ? `<div class="stdr"><button class="linkbtn sm" data-act="pFilterDrv" data-name="${esc(r.name)}">${nPen} straff, ${nWarn} advarsel</button></div>` : ""}
          ${o.cbOn && r.car ? `<div class="stdr">Fast bil: ${o.carCell(r)}</div>` : ""}</td></tr>`;
      }
      return `<tr class="strow ${isOpenRow ? "open" : ""}" data-act="stOpen" data-v="${esc(r.key)}" aria-expanded="${isOpenRow}"><td class="pos">${r.pos}</td>
        <td class="name">${esc(r.name)} <span class="chev" aria-hidden="true">${isOpenRow ? "▴" : "▾"}</span></td><td class="num muted">${behind > 0 ? "−" + fmtPts(Math.round(behind * 100) / 100) : ""}</td><td class="num tot">${fmtPts(r.total)}</td></tr>${det}`;
    }).join("");
    return `<div class="tablewrap"><table class="grid st compact"><thead><tr><th class="pos">Pos</th><th>Fører</th><th class="num" title="Poeng bak lederen">Bak</th><th class="num">Poeng</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="legend">Trykk på en fører for poeng i hver runde, straffer og fast bil. Velg «Full» for hele tabellen.</p>`;
  }

  function exportBar(kind) {
    if (!S.canWrite) return "";
    if (!S.dl) return `<span class="muted small">Nedlasting er ikke tilgjengelig i denne visningen.</span>`;
    const b = (fmt, t) => `<button class="btn sm" data-act="export" data-kind="${kind}" data-fmt="${fmt}" ${S.busy ? "disabled" : ""}>${t}</button>`;
    let extra = "";
    if (kind === "st") extra = `<button class="btn sm primary" data-act="export" data-kind="season" data-fmt="pdf" ${S.busy ? "disabled" : ""}>Hele sesongen (PDF)</button>`;
    return `<div class="exp">${b("pdf", "PDF")}${b("png", "PNG")}${b("xlsx", "Excel")}${kind === "st" ? b("csv", "CSV") : ""}<button class="btn sm" data-act="export" data-kind="${kind}" data-fmt="sdk" title="${kind === "st" ? "Standings" : "Resultatet"} for overlay i SDK Gaming: name, clubname, custid, points" ${S.busy ? "disabled" : ""}>SDK</button>${extra}</div>`;
  }

  /* ---------------- resultater ---------------- */
  function raceModel(L, res, mode) {
    const rows = CORE.computeRace(res, L, driverMap(), pensByRid()[res.id]);
    const d2on = L.d2 && L.d2.enabled;
    const d2n = (L.d2 && L.d2.name) || "Division 2";
    const list = mode === "d2" ? rows.filter((r) => r.d2pos != null || (r.dq && r.div === 2)) : rows;
    const columns = mode === "d2"
      ? [{ label: "Pos", w: 46, align: "c", bold: true }, { label: "Overall", w: 54, align: "c" }]
      : [{ label: "Pos", w: 46, align: "c", bold: true }];
    columns.push({ label: "#", w: 40, align: "c" }, { label: "Name", w: 190, align: "l", bold: true });
    if (mode === "all" && d2on) columns.push({ label: "Div", w: 36, align: "c" });
    columns.push({ label: "Car", w: 200, align: "l" }, { label: "Start\nPos", w: 44, align: "c" }, { label: "Interval", w: 76, align: "r" },
      { label: "Laps\nLed", w: 40, align: "c" }, { label: "Fastest\nLap Time", w: 70, align: "c" }, { label: "Laps\nComp", w: 44, align: "c" },
      { label: "Inc", w: 36, align: "c" }, { label: "Points", w: 52, align: "c", bold: true }, { label: "Penalty", w: 56, align: "c" });
    const out = [], styles = [], gap = gapFn(rows, mode, res);
    list.forEach((r) => {
      const pos = mode === "d2" ? (r.dq ? "DSQ" : r.d2pos) : r.dq ? "DSQ" : r.cpos;
      const pen = penText(r) || 0;
      const row = mode === "d2" ? [pos, r.dq ? "" : r.cpos] : [pos];
      row.push(r.num, r.name);
      if (mode === "all" && d2on) row.push(r.div);
      row.push(r.car, r.start ?? "", gap(r), r.led, r.best, r.laps, r.inc,
        fmtPtsNum(mode === "d2" ? r.d2pts ?? 0 : r.pts), pen);
      out.push(row);
      const rk = mode === "d2" ? r.d2pos : r.cpos;
      styles.push(row.map((_, i) => (i === 0 && rk && rk <= 3 && !r.dq ? { rank: rk } : r.dq ? { color: "#9b0010" } : {})));
    });
    const raceName = raceLabel(L, res.race);
    const track = trackOf(L, res.round);
    const title = `${L.name} - ${raceName} results${mode === "d2" ? " " + d2n : ""} from ${track}`;
    return { rows, title, sheet: `R${res.round} ${raceShort(L, res.race)}${mode === "d2" ? " Div2" : ""}`, columns, rows2: out, styles };
  }

  /** Vinneren viser total løpstid, resten gap. I Division 2 regnes gap fra Div 2-vinneren. */
  function gapFn(rows, mode, res) {
    const leader = rows.find((r) => (mode === "d2" ? r.d2pos === 1 : r.cpos === 1));
    const lg = leader ? (mode === "d2" ? CORE.secs(leader.gap) : 0) : null;
    const T = +res.raceTime || 0;
    return (r) => {
      if (r.dq && !/L$/.test(r.gap)) return r.out;
      if (r === leader) {
        const add = (rows.find((x) => x.cpos === 1) || {}).rtAdd || 0; // tidsstraff kan gi ny vinner med lengre tid
        return T && lg != null ? CORE.fmtTime(T + add + lg) : r.gap;
      }
      if (mode === "d2" && lg) { const g = CORE.secs(r.gap); if (g != null) return CORE.fmtGap(Math.max(0, g - lg)); }
      return r.gap;
    };
  }

  /* Raceday-program: økter med varighet, klokkeslett regnes fra rundens start */
  const hm = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : null; };
  const hhmm = (n) => String(Math.floor(n / 60) % 24).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
  const dur = (n) => Math.floor(n / 60) + " h " + (n % 60) + " min";
  const racedayOf = (L) => (L.raceday || []).filter((x) => x && (x.session || +x.min));
  /** Løpsslutt fra start + programmet (null hvis det mangler noe). */
  const racedayEnd = (rd, prog) => { const st = hm(rd.start); return st != null && prog.length ? hhmm(st + prog.reduce((a, x) => a + (+x.min || 0), 0)) : null; };
  /** Løpsstart fra programmet: første økt som heter Heat/Race/Feature/Løp. */
  const racedayRaceStart = (rd, prog) => { let t = hm(rd.start); if (t == null || !prog.length) return null;
    for (const x of prog) { if (/heat|race|feature|løp|sprint/i.test(x.session || "")) return hhmm(t); t += +x.min || 0; } return null; };
  function racedayTable(prog, start) {
    let t = hm(start);
    const rows = prog.map((x) => { const r = `<tr><td class="mono">${t != null ? hhmm(t) : ""}</td><td>${esc(x.session || "")}</td><td>${+x.min ? dur(+x.min) : ""}</td><td>${esc(x.info || "")}</td></tr>`; if (t != null) t += +x.min || 0; return r; }).join("");
    return `<table class="rdtab"><thead><tr><th>Time</th><th>Session</th><th>Duration</th><th>Info</th></tr></thead><tbody>${rows}${t != null ? `<tr class="end"><td class="mono">${hhmm(t)}</td><td>End</td><td></td><td></td></tr>` : ""}</tbody></table>`;
  }

  /** Kalender: alle runder i ligaen med bane, dato, løp og vinner. */
  function viewSchedule(L) {
    const rounds = L.rounds || [], races = L.races || [];
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const day = (d) => { if (!d) return null; const x = new Date(d + "T12:00:00"); return isNaN(x) ? null : x; };
    const fmt = (x) => { const t = x.toLocaleDateString(I18N.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); };
    const done = (i) => races.some((ra) => S.results["r" + (i + 1) + "-" + ra.key]);
    const next = rounds.findIndex((rd, i) => !done(i) && (!day(rd.date) || day(rd.date) >= today));
    const pens = pensByRid(), dm = driverMap();
    const winner = (rid) => { const res = S.results[rid]; if (!res) return ""; const w = CORE.computeRace(res, L, dm, pens[rid]).find((r) => r.cpos === 1); return w ? w.name : ""; };
    const nDone = rounds.filter((rd, i) => done(i)).length;
    const rows = rounds.map((rd, i) => {
      const d = day(rd.date), isNext = i === next, isDone = done(i);
      const st = isDone ? `<span class="badge ok">Kjørt</span>` : isNext ? `<span class="badge rev">Neste</span>` : d && d < today ? `<span class="badge">Venter på resultat</span>` : "";
      const raceList = races.map((ra) => { const rid = "r" + (i + 1) + "-" + ra.key, w = winner(rid);
        return `<li><span class="rl">${esc(ra.label)}</span>${S.results[rid] ? `<button class="linkbtn" data-act="schedRes" data-v="${rid}">Resultat</button>${w ? ` <span class="muted small">Vinner: ${esc(w)}</span>` : ""}` : ""}</li>`; }).join("");
      return `<li class="sround ${isNext ? "next" : ""} ${isDone ? "done" : ""}">
        <div class="sr-n">R${i + 1}</div>
        <div class="sr-main"><div class="sr-track">${esc(rd.track || "Bane ikke satt")}</div>
          <div class="sr-date">${d ? esc(fmt(d)) : "Dato ikke satt"}${rd.start ? ` · session start <b>${esc(rd.start)}</b>` : ""}${rd.race ? ` · løpsstart <b>${esc(rd.race)}</b>` : ""}</div>
          <ul class="sr-races">${raceList}</ul></div>
        <div class="sr-st">${st}</div></li>`;
    }).join("");
    return `<div class="viewhead"><div><h2>Schedule</h2><p class="muted">${esc(L.name)} · ${rounds.length} runder · ${nDone} kjørt</p></div></div>
      ${rounds.length ? `<ol class="sched">${rows}</ol>` : `<div class="empty"><h3>Ingen runder ennå</h3><p class="muted">Rundene legges inn under Oppsett liga.</p></div>`}
      ${racedayOf(L).length ? `<section class="raceday"><h3>Raceday</h3>${racedayTable(racedayOf(L), (rounds[next] || rounds.find((r) => r.start) || {}).start)}</section>` : ""}`;
  }

  /** Valg av løp: nedtrekksmeny gruppert per runde, med «Samlet» per runde, og piler til forrige/neste løp med resultat. */
  function raceOptions(L) {
    const out = [];
    (L.rounds || []).forEach((rd, i) => {
      const n = i + 1, races = L.races || [];
      const items = races.map((ra) => { const id = "r" + n + "-" + ra.key; return { id, label: ra.label, has: !!S.results[id] }; });
      if (races.length > 1 && items.filter((x) => x.has).length > 1) items.push({ id: "sum-" + n, label: "Samlet", has: true, sum: true });
      out.push({ n, track: rd.track || "", items });
    });
    return out;
  }
  function racePicker(L) {
    const groups = raceOptions(L);
    const seq = groups.flatMap((g) => g.items.filter((x) => x.has).map((x) => x.id));
    const at = seq.indexOf(S.sel);
    const prev = at > 0 ? seq[at - 1] : at < 0 && seq.length ? seq[seq.length - 1] : "", next = at >= 0 && at < seq.length - 1 ? seq[at + 1] : "";
    const opts = groups.map((g) => `<optgroup label="R${g.n} ${esc(g.track || "Runde " + g.n)}">${g.items.map((x) =>
      `<option value="${x.id}" ${S.sel === x.id ? "selected" : ""}>R${g.n} ${esc(g.track || "")} · ${esc(x.label)}${x.has ? "" : " – ikke kjørt"}</option>`).join("")}</optgroup>`).join("");
    return `<div class="rpick"><button class="btn" data-act="sel" data-v="${prev}" ${prev ? "" : "disabled"} aria-label="Forrige løp">‹</button>
      <label class="sr" for="raceSel">Løp</label><select id="raceSel" data-chg="raceSel">${opts}</select>
      <button class="btn" data-act="sel" data-v="${next}" ${next ? "" : "disabled"} aria-label="Neste løp">›</button></div>`;
  }

  /** Full eller kompakt visning (k = "res" eller "st"; lagres i nettleseren; uten valg: kompakt på smal skjerm). */
  const viewMode = (k) => store.get("csl-" + k + "view") || (window.innerWidth < 700 ? "compact" : "full");
  const viewSeg = (k) => `<div class="seg" title="${k === "st" ? "Kompakt viser plass, fører, avstand og poeng. Trykk på en fører for detaljer" : "Kompakt viser bare plass, fører, gap og poeng"}"><button class="${viewMode(k) === "full" ? "on" : ""}" data-act="viewMode" data-k="${k}" data-v="full">Full</button><button class="${viewMode(k) === "compact" ? "on" : ""}" data-act="viewMode" data-k="${k}" data-v="compact">Kompakt</button></div>`;

  /** Runden samlet: poeng i hvert løp i runden og sum, sortert på sum (lik sum: best i siste løp). Kompakt, passer på mobil. */
  function viewRoundSum(L, n, picker) {
    const races = (L.races || []).filter((ra) => S.results["r" + n + "-" + ra.key]);
    const d2on = L.d2 && L.d2.enabled;
    const mode = d2on ? S.resMode : "all";
    const d2n = (L.d2 && L.d2.name) || "Division 2";
    const pens = pensByRid(), dm = driverMap(), by = new Map();
    races.forEach((ra, j) => {
      const rid = "r" + n + "-" + ra.key;
      CORE.computeRace(S.results[rid], L, dm, pens[rid]).forEach((r) => {
        if (mode === "d2" && r.d2pos == null && !(r.dq && r.div === 2)) return;
        const e = by.get(r.key) || { name: r.name, num: r.num, div: r.div, pts: [], pos: [], tot: 0 };
        const p = r.dq ? 0 : (mode === "d2" ? r.d2pts ?? 0 : r.pts) || 0;
        e.pts[j] = r.dq ? "DSQ" : p; e.pos[j] = r.dq ? 999 : (mode === "d2" ? r.d2pos : r.cpos); e.tot += +p; by.set(r.key, e);
      });
    });
    const last = races.length - 1;
    const rows = [...by.values()].sort((a, b) => b.tot - a.tot || (a.pos[last] ?? 999) - (b.pos[last] ?? 999) || a.name.localeCompare(b.name));
    const rd = (L.rounds || [])[n - 1] || {};
    const when = rd.date ? new Date(rd.date + "T12:00").toLocaleDateString(I18N.locale, { day: "numeric", month: "long", year: "numeric" }) : "";
    const seg = d2on ? `<div class="seg"><button class="${mode === "all" ? "on" : ""}" data-act="resMode" data-v="all">Totalt</button><button class="${mode === "d2" ? "on" : ""}" data-act="resMode" data-v="d2">${esc(d2n)}</button></div>` : "";
    const body = rows.map((r, i) => `<tr class="${i === 0 ? "sumwin" : ""}"><td class="pos ${i < 3 ? "p" + (i + 1) : ""}">${i + 1}</td><td class="name">${r.num ? `<span class="muted small">#${esc(r.num)}</span> ` : ""}${esc(r.name)}</td>
      ${races.map((ra, j) => `<td class="num ${r.pos[j] <= 3 ? "p" + r.pos[j] : ""}">${r.pts[j] == null ? "" : r.pts[j] === "DSQ" ? "DSQ" : fmtPts(r.pts[j])}</td>`).join("")}<td class="num tot">${fmtPts(r.tot)}</td></tr>`).join("");
    return `<div class="viewhead"><div><h2>R${n} ${esc(trackOf(L, n))} · <span>Samlet</span></h2>
      <p class="muted">${when ? esc(when) + " · " : ""}${rows[0] ? `<span>Vinner av runden: ${esc(rows[0].name)}</span>` : ""}</p></div><div class="tools">${seg}</div></div>${picker}
      <div class="tablewrap"><table class="grid sumtab"><thead><tr><th class="pos">Pos</th><th>Fører</th>${races.map((ra) => `<th class="num">${esc(ra.label)}</th>`).join("")}<th class="num tot">Poeng</th></tr></thead><tbody>${body}</tbody></table></div>
      <p class="muted small">Poeng i hvert løp i runden, med straffer. Lik sum avgjøres av plassering i siste løp. Trykk på et løp over for hele resultatlisten.</p>`;
  }

  function viewResults(L) {
    const keys = CORE.raceKeys(L);
    const have = keys.filter((k) => S.results[k.id]);
    if (!S.sel || (!keys.find((k) => k.id === S.sel) && !/^sum-\d+$/.test(S.sel))) S.sel = have.length ? have[have.length - 1].id : keys[0] && keys[0].id;
    const picker = racePicker(L);
    const sm = /^sum-(\d+)$/.exec(S.sel || "");
    if (sm) return viewRoundSum(L, +sm[1], picker);
    const res = S.results[S.sel];
    const k = keys.find((x) => x.id === S.sel);
    if (!res) return `<div class="viewhead"><div><h2>Resultater</h2><p class="muted">Velg et løp. Fylte knapper har resultat.</p></div></div>${picker}
      <div class="empty"><h3>${k ? esc(raceLabel(L, k.race)) + " · " + esc(trackOf(L, k.round)) : ""}</h3><p class="muted">Ingen resultat importert for dette løpet.</p>
      ${S.canWrite && k ? `<button class="btn primary" data-act="importFor" data-round="${k.round}" data-race="${k.race}">Importer dette løpet</button>` : ""}</div>`;
    const d2on = L.d2 && L.d2.enabled;
    const mode = d2on ? S.resMode : "all";
    const m = raceModel(L, res, mode);
    const d2n = (L.d2 && L.d2.name) || "Division 2";
    const imported = res.importedAt ? new Date(res.importedAt).toLocaleString(I18N.locale, { dateStyle: "short", timeStyle: "short" }) : "";
    const confirmDel = S.confirm === "delRes:" + res.id;
    const srcTxt = { fil: "fra filen", beregnet: "beregnet fra snittid × runder", manuell: "lagt inn manuelt" }[res.raceTimeSrc] || "";
    const rtCtl = S.canWrite ? `<label class="rtbox"><span>Løpstid vinner</span><input id="rtInput" class="mono" value="${esc(CORE.fmtTime(res.raceTime))}" placeholder="mm:ss.000" data-chg="raceTime" aria-label="Total løpstid for vinneren" /></label>${srcTxt ? `<span class="muted small">${srcTxt}</span>` : ""}`
      : "";
    const ctrl = S.canWrite ? `${rtCtl}<label class="chk"><input type="checkbox" data-chg="half" ${res.half ? "checked" : ""}/> Halve poeng</label>
      ${confirmDel ? `<span class="confirm">Slette resultatet? <button class="btn sm danger" data-act="delRes">Slett</button><button class="btn sm ghost" data-act="cancelConfirm">Avbryt</button></span>`
        : `<button class="btn sm ghost" data-act="askDelRes">Slett resultat</button>`}` : "";
    const head = `<div class="viewhead"><div><h2>R${res.round} ${esc(raceLabel(L, res.race))} · ${esc(trackOf(L, res.round))}</h2>
      <p class="muted">${esc(res.format || "")}${res.source ? " · " + esc(res.source) : ""}${imported ? " · importert " + imported : ""}</p></div>
      <div class="tools">${viewSeg("res")}${d2on ? `<div class="seg"><button class="${mode === "all" ? "on" : ""}" data-act="resMode" data-v="all">Totalt</button><button class="${mode === "d2" ? "on" : ""}" data-act="resMode" data-v="d2">${esc(d2n)}</button></div>` : ""}${exportBar("race")}</div></div>`;
    const list = mode === "d2" ? m.rows.filter((r) => r.d2pos != null || (r.dq && r.div === 2)) : m.rows;
    const gap = gapFn(m.rows, mode, res);
    const pOn = protestsOn(L);
    const open = pOn ? S.protests.filter((p) => isOpen(p) && "r" + p.round + "-" + p.race === res.id) : [];
    const clubs = clubMap(L), clubCol = false;
    const noPen = !list.some((r) => (r.pp && r.pp.length) || penCell(r)); // kompakt: skjul tom straff-kolonne
    const body = list.map((r) => {
      const pos = mode === "d2" ? (r.dq ? "DSQ" : r.d2pos) : r.dq ? "DSQ" : r.cpos;
      const rk = mode === "d2" ? r.d2pos : r.cpos;
      const pts = mode === "d2" ? r.d2pts ?? 0 : r.pts;
      const mv = r.origPos && r.origPos !== r.pos && !r.dq ? (r.pos < r.origPos ? `<span class="mv up" title="Opp ${r.origPos - r.pos} plass(er) etter straff">▲${r.origPos - r.pos}</span>` : `<span class="mv dn" title="Ned ${r.pos - r.origPos} plass(er) etter straff">▼${r.pos - r.origPos}</span>`) : "";
      const op = open.filter((p) => isAccused(p, r.key)).map((p) => `<button class="openpill" data-act="openCase" data-no="${p.no}" title="Protest til behandling mot føreren">Protest #${p.no}</button>`).join("");
      return `<tr class="${r.dq ? "isdq" : ""} ${r.pp && r.pp.length ? "hadpen" : ""}"><td class="pos ${!r.dq && rk <= 3 ? "p" + rk : ""}">${pos}</td>
        ${mode === "d2" ? `<td class="num muted">${r.dq ? "" : r.cpos}</td>` : ""}
        <td class="num x">${esc(r.num)}</td><td class="name">${esc(r.name)}${mv}${op}</td>${clubCol ? `<td class="club">${esc(clubs.get(CORE.norm(r.name)) || r.club || "")}</td>` : ""}
        ${mode === "all" && d2on ? `<td class="num x"><span class="div d${r.div}" title="Divisjon fra ${r.divSrc}">${r.div}</span></td>` : ""}
        <td class="car x">${esc(r.car)}</td><td class="num x">${r.start ?? ""}</td><td class="num mono ${(mode === "d2" ? r.d2pos : r.cpos) === 1 && res.raceTime ? "rtime" : ""}">${esc(gap(r))}${r.tpen && !r.dq ? ` <span class="muted small">(inkl. ${fmtPts(r.tpen)} s)</span>` : ""}</td>
        <td class="num x">${r.led}</td><td class="num mono x">${esc(r.best)}</td><td class="num x">${r.laps}</td><td class="num x">${r.inc}</td>
        <td class="num tot">${fmtPts(pts)}</td><td class="pen ${noPen ? "x" : ""}">${[...new Set((r.pp || []).map((x) => x.case))].map((no) => r.pp.filter((x) => x.case === no).map((x) => `<span class="penpill">${esc(penShort(x))}</span>`).join(" ") + " " + caseLink(no, "Sak #" + no)).join(" ")}${penCell(r)}</td></tr>`;
    }).join("");
    const nDq = m.rows.filter((r) => r.dq).length, n2 = m.rows.filter((r) => r.div === 2).length;
    const dl = pOn ? CORE.protestDeadline(L, res.round) : null;
    const banner = open.length || (pOn && protestCfg(L).enabled && dl && Date.now() < dl)
      ? `<div class="status prov"><b>Foreløpig resultat</b><span>${open.length ? `${open.length === 1 ? "1 protest er" : open.length + " protester er"} til behandling i dette løpet: ${open.map((p) => caseLink(p.no, "Sak #" + p.no)).join(", ")}. Plasseringer og poeng kan endres.` : "Protestfristen er ikke ute ennå."}</span>${dl ? `<span class="grow muted small">Protestfrist: ${fmtDate(dl, true)}</span>` : ""}</div>` : "";
    const raceCases = pOn ? S.protests.filter((p) => isDone(p) && p.decision && ["pen", "warn"].includes(p.decision.outcome) && "r" + p.round + "-" + p.race === res.id) : [];
    const penList = raceCases.length ? `<section class="panel" style="margin-top:14px"><h3>Straffer i dette løpet</h3><div class="tablewrap"><table class="grid pentab"><thead><tr><th>Sak</th><th>Fører</th><th>Hendelse</th><th>Straff</th><th>Effekt</th></tr></thead><tbody>
      ${raceCases.flatMap((p) => (decDrivers(p).length ? decDrivers(p) : [{ name: "" }]).map((w) => [p, w])).map(([p, w]) => { const r = m.rows.find((x) => x.key === CORE.norm(w.name));
        const eff = w.outcome !== "pen" ? "Ingen endring" : !p.decision.apply ? "Ikke lagt inn i resultatet" : r ? (r.dq ? "Diskvalifisert, 0 poeng" : (r.origPos && r.origPos !== r.pos ? `${r.origPos}. → ${r.pos}. plass · ` : "") + fmtPts(r.pts) + " poeng") : "";
        return `<tr><td>${caseLink(p.no, "#" + p.no)}</td><td class="name">${esc(w.name)}</td><td class="muted">${p.lap ? LAP + " " + p.lap + " · " : ""}${esc(p.kind || "")}</td><td>${w.outcome ? itemPill(w) : outcomePill(p.decision)}</td><td class="muted">${esc(eff)}</td></tr>`; }).join("")}
      </tbody></table></div></section>` : "";
    return head + picker + banner + `<div class="bar">${ctrl}<span class="muted small">${m.rows.length} førere · ${n2} i ${esc(d2n)}${nDq ? " · " + nDq + " DSQ" : ""}</span></div>
      <div class="tablewrap"><table class="grid res ${viewMode("res") === "compact" ? "compact" : ""}"><thead><tr>
        <th class="pos">${mode === "d2" ? "Pos" : "Pos"}</th>${mode === "d2" ? `<th class="num">Totalt</th>` : ""}<th class="num x">#</th><th>Fører</th>${clubCol ? `<th class="club">Klubb</th>` : ""}
        ${mode === "all" && d2on ? `<th class="num x">Div</th>` : ""}<th class="x">Bil</th><th class="num x">Start</th><th class="num">Gap</th><th class="num x">Ledet</th>
        <th class="num x">Beste runde</th><th class="num x">${LAPS}</th><th class="num x">Inc</th><th class="num">Poeng</th><th class="${noPen ? "x" : ""}">Straff</th></tr></thead>
        <tbody>${body}</tbody></table></div>
      <p class="legend">Straff: straffer gis av stewards i protestsaker og vises med lenke til saken. Status DQ i filen gir 0 poeng automatisk.${anyProtestLeague() ? ` Var du involvert i en hendelse? <button class="linkbtn" data-act="newProtest" data-rid="${esc(res.id)}">Send inn protest</button>` : ""}</p>${penList}`;
  }

  /** Straff lagt inn manuelt i resultatet (eldre ordning). Vises bare som informasjon. */
  function penCell(r) {
    const p = r.p;
    if (!p || (p.t === "pts" && !(+p.v > 0))) return "";
    return ` <span class="penpill" title="Lagt inn av arrangør i resultatet">${esc(p.t === "pts" ? "−" + fmtPts(p.v) + " p" : p.t)}</span>`;
  }

  /* ---------------- versjon og release notes (bjella, bare arrangører og stewards) ---------------- */
  const relSeen = () => { try { return localStorage.getItem("csl-relseen") || ""; } catch (e) { return ""; } };
  function relBell() {
    const en = I18N.lang === "en", isNew = relSeen() !== APP_VERSION;
    const fmt = (d) => new Date(d + "T12:00:00").toLocaleDateString(I18N.locale, { day: "numeric", month: "long", year: "numeric" });
    const pop = S.relOpen ? `<div class="relpop" role="dialog" aria-label="${en ? "What's new" : "Hva er nytt"}"><div class="relhead"><b>${en ? "What's new" : "Hva er nytt"}</b><span>${en ? "Version" : "Versjon"} ${esc(APP_VERSION)}</span><button class="relx" data-act="relToggle" aria-label="${en ? "Close" : "Lukk"}">×</button></div>
      <div class="relbody">${RELEASES.map((r) => `<section><h4>${en ? "Version" : "Versjon"} ${esc(r.v)} <span>${esc(fmt(r.date))}</span></h4><ul>${(en ? r.en : r.no).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>`).join("")}</div></div>` : "";
    return `<span class="relwrap" data-notr><button class="bell ${isNew ? "new" : ""}" data-act="relToggle" title="${en ? "What's new" : "Hva er nytt"} · v${esc(APP_VERSION)}" aria-expanded="${!!S.relOpen}" aria-label="${en ? "What's new, version" : "Hva er nytt, versjon"} ${esc(APP_VERSION)}${isNew ? (en ? " (new)" : " (nytt)") : ""}">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg><span class="ver">v${esc(APP_VERSION)}</span></button>${pop}</span>`;
  }

  /* ---------------- protester: hjelpere ---------------- */
  const protestCfg = (L) => CORE.protestDefaults(L && L.protests);
  const protestsOn = (L) => Array.isArray(S.protests) && (protestCfg(L).enabled || S.protests.length > 0);
  const protestTab = (L) => protestsOn(L) || (Array.isArray(S.protests) && S.leagues.some((l) => protestCfg(l).enabled));
  const isOpen = (p) => ["submitted", "review", "appealed"].includes(p.status);
  const isDone = (p) => ["decided", "closed"].includes(p.status);
  const driverById = (id) => S.drivers.find((d) => d.id === id) || null;
  const driverName = (id, fallback) => { const d = id && driverById(id); return d ? d.name : fallback || ""; };
  const driverNum = (id) => { const d = id && driverById(id); return d && d.num ? d.num : ""; };
  /** Førerne som fikk straff eller advarsel i saken, med egen avgjørelse ({outcome, pens}) og dagens navn. */
  const decDrivers = (p) => CORE.decisionFor(p.decision).map((w) => ({ ...w, name: driverName(w.id, w.name) })).filter((w) => w.outcome === "pen" || w.outcome === "warn");
  const decDriverName = (p) => decDrivers(p).map((w) => w.name).join(", ");
  /** Førerne det protesteres mot: against_driver + against_more (flere førere i samme protest). */
  const accused = (p) => [{ id: p.against_driver, name: driverName(p.against_driver, p.against_name), num: p.against_num || driverNum(p.against_driver) }]
    .concat((p.against_more || []).map((x) => ({ id: x.id, name: driverName(x.id, x.name), num: driverNum(x.id) })));
  const accusedText = (p) => accused(p).map((a) => a.name).join(", ");
  const isAccused = (p, key) => accused(p).some((a) => CORE.norm(a.name) === key);
  const agHtml = (p) => accused(p).map((a) => `<div class="drvn">${a.num ? `<span class="n">#${esc(a.num)}</span>` : ""}${esc(a.name)}</div>`).join("");
  /** Fast innsender for innloggede arrangører og stewards (ingen kvote eller frist). */
  const RC = ["Race Control"];
  function pensByRid() { return Array.isArray(S.protests) ? CORE.protestPens(S.protests, (id) => driverName(id, "")) : {}; }
  const caseLink = (no, label) => `<button class="caselink" data-act="openCase" data-no="${no}">${esc(label || "#" + no)}</button>`;
  const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "").trim()) ? String(u).trim() : "");
  function fmtDate(v, withDay) {
    if (!v) return "";
    const d = new Date(v); if (isNaN(d)) return "";
    return d.toLocaleString(I18N.locale, withDay ? { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  }
  function penShort(x) {
    if (!x) return "";
    if (x.t === "pts") return "−" + fmtPts(x.v) + " p";
    if (x.t === "time") return "+" + fmtPts(x.v) + " s";
    return x.t;
  }
  function penText(r) {
    const parts = (r.pp || []).map(penShort);
    if (r.p) parts.push(r.p.t === "pts" ? "-" + fmtPts(r.p.v) : r.p.t);
    return parts.join(", ");
  }
  function penLong(pen) {
    if (!pen) return "";
    if (pen.t === "pts") return fmtPts(pen.v) + " poeng trekk";
    if (pen.t === "time") return fmtPts(pen.v) + " sekunder tidsstraff";
    if (pen.t === "DSQ") return "Diskvalifisert fra løpet";
    return pen.t;
  }
  const decPens = (d) => CORE.decisionPens(d);
  /** Straffene valgt i avgjørelsesskjemaet. DSQ utelukker de andre. */
  function formPens(D) {
    if (D.dsq) return [{ t: "DSQ", v: 0 }];
    const out = [];
    if (D.pts && +D.ptsV > 0) out.push({ t: "pts", v: +D.ptsV });
    if (D.time && +D.timeV > 0) out.push({ t: "time", v: +D.timeV });
    return out;
  }
  const OUTCOME = { nfa: "Ingen videre handling", warn: "Advarsel", pen: "Straff", rejected: "Avvist" };
  function outcomeText(d) {
    if (!d) return "";
    if (d.per) return CORE.decisionFor(d).filter((w) => w.outcome !== "nfa").map((w) => driverName(w.id, w.name) + ": " + itemLong(w)).join(" · ") || OUTCOME.nfa;
    return d.outcome === "pen" ? "Straff · " + decPens(d).map(penLong).join(" og ") : OUTCOME[d.outcome] || "";
  }
  /** Avgjørelsen for én fører (fra decDrivers / CORE.decisionFor). */
  const itemLong = (w) => (w.outcome === "pen" ? w.pens.map(penLong).join(" og ") : OUTCOME[w.outcome] || "");
  const itemShort = (w) => (w.outcome === "pen" ? w.pens.map(penShort).join(" ") : OUTCOME[w.outcome] || "");
  const itemPill = (w) => (w.outcome === "pen" ? w.pens.map((x) => `<span class="penpill">${esc(penShort(x))}</span>`).join(" ") : `<span class="badge ${w.outcome === "nfa" ? "nfa" : ""}">${esc(OUTCOME[w.outcome] || "")}</span>`);
  /** Førerne i avgjørelsesskjemaet: de det protesteres mot + de som er lagt til. */
  const decWho = (p, D) => [...new Set(accused(p).map((a) => a.id).filter(Boolean).concat(D.drivers))];
  /** Ulik avgjørelse per fører er bare mulig ved straff/advarsel og minst to førere. */
  const perOn = (p, D) => !!D.per && (D.outcome === "pen" || D.outcome === "warn") && decWho(p, D).length > 1;
  const eachOf = (D, id) => (D.each && D.each[id]) || { o: !D.drivers.length || D.drivers.includes(id) ? (D.outcome === "warn" ? "warn" : "pen") : "nfa", pts: D.pts, ptsV: D.ptsV, time: D.time, timeV: D.timeV, dsq: D.dsq };
  /** Avgjørelsen per fører slik skjemaet står: [{id, outcome, pens}]. */
  function formItems(p, D) {
    if (perOn(p, D)) return decWho(p, D).map((id) => { const e = eachOf(D, id); return { id, outcome: e.o, pens: e.o === "pen" ? formPens(e) : [] }; });
    if (D.outcome !== "pen" && D.outcome !== "warn") return [];
    const pens = D.outcome === "pen" ? formPens(D) : [];
    return D.drivers.map((id) => ({ id, outcome: D.outcome, pens }));
  }
  /** Avgjørelsen som lagres (uten regel, begrunnelse osv.). */
  function formDecision(p, D) {
    const per = perOn(p, D), items = formItems(p, D), hit = items.filter((w) => w.outcome !== "nfa");
    const outcome = per ? (hit.some((w) => w.outcome === "pen") ? "pen" : hit.length ? "warn" : "nfa") : D.outcome;
    const pens = per ? [] : D.outcome === "pen" ? formPens(D) : [];
    return { outcome, per, items,
      drivers: items.map((w) => (per ? { id: w.id, name: driverName(w.id, ""), outcome: w.outcome, pens: w.pens } : { id: w.id, name: driverName(w.id, "") })),
      driver: hit.length ? hit[0].id : null, driverName: hit.map((w) => driverName(w.id, "")).join(", "),
      pens, pen: pens[0] || null, apply: items.some((w) => w.outcome === "pen") && !!D.apply };
  }
  const decSummary = (d) => outcomeText(d) + (!d.per && d.driverName ? " · " + d.driverName : "");
  function outcomePill(d) {
    if (!d) return "";
    if (d.outcome === "pen") return decPens(d).map((x) => `<span class="penpill">${esc(penShort(x))}</span>`).join(" ");
    return `<span class="badge ${d.outcome === "nfa" ? "nfa" : ""}">${esc(OUTCOME[d.outcome] || "")}</span>`;
  }
  function statusBadge(p) {
    if (p.status === "submitted") return `<span class="badge sub">Sendt inn</span>`;
    if (p.status === "review") return `<span class="badge rev">Under behandling</span>`;
    if (p.status === "appealed") return `<span class="badge app">Anket</span>`;
    const d = p.decision;
    if (!d) return `<span class="badge">Lukket</span>`;
    if (d.outcome === "pen") return `<span class="badge pen">Straff</span>`;
    if (d.outcome === "nfa") return `<span class="badge nfa">Ingen videre handling</span>`;
    return `<span class="badge">${esc(OUTCOME[d.outcome] || "Lukket")}</span>`;
  }
  const findCase = (no) => (S.protests || []).find((p) => p.no === +no) || null;
  const anyProtestLeague = () => S.leagues.some((l) => protestCfg(l).enabled);
  /** Protester igjen for en fører i en runde (hentes fra databasen og huskes til neste endring). */
  const quotaKey = (round, did) => round + ":" + did;
  async function needQuota(L, round, did) {
    const k = quotaKey(round, did);
    if (!did || S.quota[k] != null || S.quota["_" + k]) return;
    S.quota["_" + k] = true;
    try { S.quota[k] = await DATA.quota(L.id, round, did); } catch (e) {} finally { delete S.quota["_" + k]; }
    softRender();
  }
  /** Førere i et løp, hentet fra resultatfilen, koblet til førerlisten (id). */
  function raceDrivers(rid) {
    const res = S.results[rid]; if (!res) return [];
    const dm = driverMap();
    return (res.rows || []).map((r) => { const d = dm.get(CORE.norm(r.name)); return d ? { id: d.id, name: d.name, num: r.num || d.num || "" } : null; })
      .filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, "nb"));
  }
  const raceOpts = (L) => CORE.raceKeys(L).filter((k) => S.results[k.id]).map((k) => ({ ...k, name: `R${k.round} ${trackOf(L, k.round)} · ${raceLabel(L, k.race)}` }));
  /** Starttid i sekunder fra en YouTube-lenke: t=90, t=90s, t=1m30s, t=1h2m3s eller start=90. */
  const ytStart = (u) => {
    const m = String(u).match(/[?&#](?:t|start)=([\dhms]+)/i); if (!m) return 0;
    const v = m[1].toLowerCase(); if (/^\d+$/.test(v)) return +v;
    const part = (x) => { const r = v.match(new RegExp("(\\d+)" + x)); return r ? +r[1] : 0; };
    return part("h") * 3600 + part("m") * 60 + part("s");
  };
  const embedUrl = (u) => {
    let m = String(u).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i);
    if (m) { const t = ytStart(u); return "https://www.youtube-nocookie.com/embed/" + m[1] + (t ? "?start=" + t : ""); }
    m = String(u).match(/streamable\.com\/(?:e\/)?([a-z0-9]+)/i);
    if (m) return "https://streamable.com/e/" + m[1];
    return "";
  };
  const VID_MB = 50;
  const mb = (n) => (n / 1048576).toLocaleString(I18N.locale, { maximumFractionDigits: n < 10485760 ? 1 : 0 }) + " MB";
  /** Spør databasen om ligaen tar imot opplastet video, og hvor mange videoer det er plass til (S.vup = {lid, ok, max}). */
  function needVideoOk(L) {
    if (S.vup && S.vup.lid === L.id) return S.vup.ok === true;
    const v = (S.vup = { lid: L.id, ok: null, max: 1 });
    Promise.all([DATA.videoOk(L.id), DATA.videoMax()]).then(([ok, max]) => { v.ok = ok; v.max = max; if (S.vup === v) { refreshVideo(); softRender(); } }).catch(() => {});
    return false;
  }
  /** Videoene i skjemaet: o.vids = [{mode: "link"|"file", link, file, up}], minst én. o = S.pf eller S.reply. */
  const vidsOf = (o) => (o.vids && o.vids.length ? o.vids : (o.vids = [{}]));
  const vidMax = () => (S.vup && S.vup.max) || 1;
  /** Tar vare på lenkene som er skrevet inn, før skjemaet tegnes på nytt. */
  const keepVids = (o) => { if (o) document.querySelectorAll(".vidfld [data-vlink]").forEach((el) => { const v = vidsOf(o)[+el.dataset.vlink]; if (v) v.link = el.value; }); };
  /** Tegner bare videofeltet på nytt når databasen har svart. softRender venter til ingen skriver, og svarskjemaet har markøren i tekstfeltet fra start. */
  function refreshVideo() {
    const el = $(".vidfld"), o = vidForm(), L = league(); if (!el || !o || !L || S.upl) return;
    keepVids(o);
    const a = document.activeElement, id = a && el.contains(a) ? a.id : "", pos = id && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null;
    el.outerHTML = videoField(L, o);
    const n = id && document.getElementById(id);
    if (n) { n.focus(); if (pos && n.setSelectionRange) n.setSelectionRange(pos[0], pos[1]); }
  }
  /** Videofeltet i protest- og svarskjemaet: én eller flere videoer, hver som lenke eller fil. */
  function videoField(L, o) {
    const can = needVideoOk(L), pf = o === S.pf, req = pf && protestCfg(L).video === "req", max = vidMax(), vids = vidsOf(o), many = vids.length > 1;
    const isFile = (v) => can && v.mode === "file";
    const slot = (v, i) => `<div class="vidslot">${can || many ? `<div class="vidhead">${many ? `<b>Video ${i + 1}</b>` : ""}
        ${can ? `<div class="seg"><button type="button" data-act="vidMode" data-i="${i}" data-v="link" class="${isFile(v) ? "" : "on"}">Lim inn lenke</button><button type="button" data-act="vidMode" data-i="${i}" data-v="file" class="${isFile(v) ? "on" : ""}">Last opp fil</button></div>` : ""}
        ${many && !S.upl ? `<button class="btn sm ghost" type="button" data-act="vidDel" data-i="${i}">Fjern</button>` : ""}</div>` : ""}
      ${!isFile(v) ? `<input id="vidLink${i}" data-vlink="${i}" type="url" aria-label="Lenke til video" maxlength="500" value="${esc(v.link || "")}" placeholder="${pf ? "https://youtu.be/…" : "Lenke til YouTube, Streamable e.l."}" />`
        : v.file ? `<div class="vidfile"><span data-notr>${esc(v.file.name)}</span><span class="muted small">${mb(v.file.size)}</span>${S.upl || many ? "" : `<button class="btn sm ghost" type="button" data-act="vidClear" data-i="${i}">Fjern</button>`}</div>`
        : `<input type="file" id="vidFile${i}" data-chg="vidFile" data-i="${i}" accept=".mp4,.m4v,.mov,.webm,video/mp4,video/quicktime,video/webm" aria-label="Velg videofil" />`}</div>`;
    return `<div class="fld s4 vidfld"><span>Video${req ? "" : " (valgfritt)"}</span>
      <div class="vidtip"><p><b>Vis gjerne hendelsen fra flere kameravinkler</b></p><p>Ta med både din egen bil og den eller de andre bilene som var involvert. Da blir det lettere for stewards å avgjøre saken.</p>
        ${S.vup.ok == null ? "" : `<p>${max > 1 ? `Du kan legge ved inntil ${max} videoer.` : o.kind === "response" ? "Hvert svar har plass til én video. Klipp vinklene sammen til én video, eller send ett svar per video." : "Det er plass til én video her. Klipp vinklene sammen til én video, eller legg til flere etterpå med «Legg til svar / bevis» i saken."}</p>`}</div>
      ${vids.map(slot).join("")}
      ${vids.length < max && !S.upl ? `<button class="btn sm vidadd" type="button" data-act="vidAdd">+ Legg til en video</button>` : ""}
      ${vids.some(isFile) ? `<span class="hint">MP4, MOV eller WebM, maks ${VID_MB} MB. MP4 virker best. Klipp videoen så den bare viser hendelsen. Er den for stor, legg den på YouTube og lim inn lenken. Videoen slettes etter ${VID_DAYS} dager, men aldri før saken er ferdig behandlet.</span>` : ""}
      ${pf && vids.some((v) => !isFile(v)) ? `<span class="hint">Lenke til en video som kan spilles av (YouTube, Streamable, Google Drive), ikke en iRacing-replayfil. Sett delingen til «alle med lenken».<br><b>YouTube: lim inn lenken med tidsstempel</b>, så starter videoen der hendelsen skjer. Sett videoen på pause der hendelsen begynner, høyreklikk og velg «Kopier videonettadressen ved gjeldende tidspunkt», eller trykk Del og kryss av for «Start ved». Lenken ender da med for eksempel <code>?t=754</code>.</span>` : ""}</div>`;
  }
  const uplPct = (u) => (u.of > 1 ? u.n + "/" + u.of + " · " : "") + u.pct + " %";
  const uplText = (def) => (S.upl ? `<span>Laster opp video…</span> <span id="uplPct" data-notr>${uplPct(S.upl)}</span>` : def);
  /** Sjekker videoene i skjemaet. Gir en feilmelding, eller "". */
  function vidError(L, o, req) {
    const can = needVideoOk(L), vids = vidsOf(o), links = vids.filter((v) => !(can && v.mode === "file")).map((v) => (v.link || "").trim()).filter(Boolean);
    if (links.some((u) => !safeUrl(u))) return "Videolenken må begynne med https://";
    if (req && !links.length && !vids.some((v) => can && v.mode === "file" && v.file)) return can ? "Legg ved minst én video, som lenke eller fil." : "Legg ved en lenke til video.";
    return "";
  }
  /** Laster opp filene som er valgt i skjemaet, én om gangen. Gir alle videoadressene, én per linje. null hvis det gikk galt eller ble avbrutt. */
  async function sendVideos(L, o) {
    const can = needVideoOk(L), use = vidsOf(o).map((v) => (can && v.mode === "file" ? (v.file ? { v } : null) : { link: (v.link || "").trim() })).filter((x) => x && (x.v || x.link));
    const files = use.filter((x) => x.v && !x.v.up); // v.up = lastet opp i et tidligere forsøk
    if (files.length) {
      const u = (S.upl = { pct: 0, n: 1, of: files.length }); render();
      const show = () => { const el = $("#uplPct"); if (el) el.textContent = uplPct(u); };
      try {
        await EXPORT.loadScript("https://cdn.jsdelivr.net/npm/tus-js-client@4.3.1/dist/tus.min.js").catch(() => { throw new Error("Fikk ikke lastet opp videoen. Sjekk nettforbindelsen og prøv igjen."); });
        for (const [i, x] of files.entries()) {
          if (u.stop) return null;
          u.n = i + 1; u.pct = 0; show();
          u.job = DATA.uploadVideo(window.tus, window.CSL_CONFIG.supabaseUrl, window.CSL_CONFIG.supabaseAnonKey, L.id, x.v.file, (p) => { u.pct = p; show(); });
          x.v.up = await u.job.promise;
        }
        if (u.stop) return null;
      } catch (e) { if (!e.aborted) toast(e.message, "err"); return null; }
      finally { if (S.upl === u) S.upl = null; }
    }
    return use.map((x) => (x.v ? x.v.up : x.link)).join("\n");
  }
  function stopUpload() { const u = S.upl; if (!u) return; u.stop = true; S.upl = null; S.busy = ""; if (u.job) u.job.abort(); }
  window.addEventListener("beforeunload", (e) => { if (S.upl) { e.preventDefault(); e.returnValue = ""; } });
  const vidForm = () => (S.tab === "protests" && S.pv.mode === "new" ? S.pf : S.reply);
  /** Endrer listen over videoer i skjemaet som er åpent, uten å miste det som er skrevet. */
  function vidEdit(fn) { const o = vidForm(); if (!o || S.upl || S.busy) return; if (o === S.reply) keepReply(); else { keepVids(o); if ($("#pfDescr")) o.descr = $("#pfDescr").value; } fn(vidsOf(o)); render(); }
  const keepReply = () => { if (S.reply && $("#rpText")) { S.reply.text = $("#rpText").value; keepVids(S.reply); if ($("#rpDriver")) S.reply.driver = $("#rpDriver").value; } };
  /** Alle videoene i en sak eller hendelse. */
  function videoBlocks(s) {
    const l = DATA.videoList(s).filter((u) => u === "slettet" || safeUrl(u));
    return l.map((u, i) => (l.length > 1 ? `<h4 class="vidno">Video ${i + 1}</h4>` : "") + videoBlock(u)).join("");
  }
  const videoLinks = (s) => { const l = DATA.videoList(s).filter((u) => u === "slettet" || safeUrl(u));
    return l.map((u, i) => (u === "slettet" ? videoBlock(u) : `<div class="small"><a href="${esc(safeUrl(u))}" target="_blank" rel="noopener noreferrer nofollow">${l.length > 1 ? `Video ${i + 1} ↗` : "Video ↗"}</a></div>`)).join(""); };
  function videoBlock(u) {
    if (u === "slettet") return `<p class="muted small">Videoen er slettet for å frigjøre plass.</p>`;
    const url = safeUrl(u); if (!url) return "";
    if (DATA.videoName(url)) return `<div class="videobox"><video controls preload="metadata" playsinline src="${esc(url)}"></video></div>
      <p class="small"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer nofollow">Åpne videoen i ny fane ↗</a></p>`;
    const em = embedUrl(url);
    return `${em ? `<div class="videobox"><iframe src="${esc(em)}" title="Video" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ""}
      <p class="small"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer nofollow">Åpne videoen i ny fane ↗</a></p>`;
  }

  /* ---------------- protester: visninger ---------------- */
  function viewProtests(L) {
    if (!Array.isArray(S.protests)) return `<div class="empty"><div class="spin"></div><p>Henter protester…</p></div>`;
    const pv = S.pv;
    if (pv.mode === "new") return viewProtestForm(L);
    const p = pv.id ? S.protests.find((x) => x.id === pv.id) : null;
    if (pv.mode === "case" && p) return viewCase(L, p);
    if (pv.mode === "decide" && p && S.canSteward) return viewDecide(L, p);
    pv.mode = "list";
    return viewProtestList(L);
  }

  function caseCard(L, p) {
    const by = driverName(p.by_driver, p.by_name), ag = driverName(p.against_driver, p.against_name);
    const nb = p.by_num || driverNum(p.by_driver), na = p.against_num || driverNum(p.against_driver);
    const d = p.decision;
    const right = isOpen(p)
      ? `<div><div class="lbl">Status</div>${statusBadge(p)}${p.status === "appealed" && d ? `<div class="small muted dec">Opprinnelig: ${esc(outcomeText(d))}</div>` : ""}</div>`
      : `<div><div class="lbl">Avgjørelse</div>${statusBadge(p)}${d ? `<div class="dec">${esc(d.per ? decDrivers(p).map((w) => itemShort(w) + " · " + w.name).join(" / ") : d.outcome === "pen" ? decPens(d).map(penShort).join(" ") + " · " + decDriverName(p) : d.outcome === "warn" ? "Advarsel · " + decDriverName(p) : d.outcome === "nfa" ? "Racinghendelse" : "")}</div>` : ""}</div>`;
    return `<div class="case ${isOpen(p) ? "open" : ""}"><span class="no">Sak #${p.no}</span>
      <div><div class="lbl">Sendt inn av</div><div class="drvn">${nb ? `<span class="n">#${esc(nb)}</span>` : ""}${esc(by)}</div></div>
      <div><div class="lbl">Mot</div>${agHtml(p)}</div>
      <div><div class="lbl">Hendelse</div><div>R${p.round} ${esc(raceLabel(L, p.race))}${p.lap ? " · " + LAP + " " + p.lap : ""}</div><div class="muted small">${esc(p.kind || "")}</div></div>
      ${right}
      <div class="act"><button class="btn" data-act="openCase" data-no="${p.no}">Se detaljer</button></div></div>`;
  }

  function viewProtestList(L) {
    const cfg = protestCfg(L), f = S.pv.f;
    const keys = raceOpts(L);
    let list = S.protests.slice();
    if (f.rid) list = list.filter((p) => "r" + p.round + "-" + p.race === f.rid);
    if (f.no) list = list.filter((p) => String(p.no) === String(f.no).replace("#", "").trim());
    if (f.drv) list = list.filter((p) => [driverName(p.by_driver, p.by_name), ...accused(p).map((a) => a.name)].some((n) => CORE.norm(n) === CORE.norm(f.drv)));
    if (f.st === "open") list = list.filter(isOpen); else if (f.st === "done") list = list.filter((p) => !isOpen(p));
    const open = list.filter(isOpen).sort((a, b) => b.no - a.no), done = list.filter((p) => !isOpen(p)).sort((a, b) => b.no - a.no);
    const names = [...new Set(S.protests.flatMap((p) => [driverName(p.by_driver, p.by_name), ...accused(p).map((a) => a.name)]))].filter(Boolean).sort((a, b) => a.localeCompare(b, "nb"));
    // frist for siste runde med resultat
    let info = "";
    const last = keys[keys.length - 1];
    if (cfg.enabled && last) {
      const dl = CORE.protestDeadline(L, last.round);
      info = `<div class="note"><b>Frist:</b><span>${dl ? (Date.now() < dl ? `Protester for R${last.round} ${esc(trackOf(L, last.round))} kan sendes inn til <b>${fmtDate(dl, true)}</b>.` : `Fristen for R${last.round} ${esc(trackOf(L, last.round))} gikk ut ${fmtDate(dl, true)}.`) : `Protester sendes inn senest ${cfg.deadlineH} timer etter løpsslutt.`}
        Hver fører har ${cfg.perRound} protester per runde. En protest som fører fram, gis tilbake.</span></div>`;
    }
    const sel = (v, cur) => (String(v) === String(cur) ? "selected" : "");
    return `<div class="viewhead"><div><h2>Protester</h2><p class="muted">Send inn hendelser, og følg stewardenes avgjørelser og anker. Alle kan lese sakene.</p></div></div>
      <div class="filters">
        <label class="fld"><span>Løp</span><select data-chg="pf.rid"><option value="">Alle løp</option>${keys.map((k) => `<option value="${k.id}" ${sel(k.id, f.rid)}>${esc(k.name)}</option>`).join("")}</select></label>
        <label class="fld"><span>Sak #</span><input data-chg="pf.no" value="${esc(f.no)}" placeholder="f.eks. 12" style="width:100px" inputmode="numeric" /></label>
        <label class="fld"><span>Fører</span><select data-chg="pf.drv"><option value="">Alle førere</option>${names.map((n) => `<option ${sel(n, f.drv)}>${esc(n)}</option>`).join("")}</select></label>
        <label class="fld"><span>Status</span><select data-chg="pf.st"><option value="">Alle saker</option><option value="open" ${sel("open", f.st)}>Til behandling</option><option value="done" ${sel("done", f.st)}>Avgjort</option></select></label>
        <div class="grow">${anyProtestLeague() ? `<button class="btn primary" data-act="newProtest">+ Send inn protest</button>` : ""}</div>
      </div>
      ${info}
      ${!cfg.enabled ? `<div class="note"><b>Stengt</b><span>Denne løpsserien tar ikke imot nye protester.${S.canWrite ? " Slå det på under Oppsett → Protester." : ""}</span></div>` : ""}
      ${open.length ? `<div class="sechead open"><h3>Til behandling · ${open.length}</h3><span class="muted small">Venter på avgjørelse eller ankebehandling</span></div>${open.map((p) => caseCard(L, p)).join("")}` : ""}
      ${done.length ? `<div class="sechead done"><h3>Avgjort · ${done.length}</h3></div>${done.map((p) => caseCard(L, p)).join("")}` : ""}
      ${!list.length ? `<div class="empty"><h3>${S.protests.length ? "Ingen saker passer filteret" : "Ingen protester ennå"}</h3></div>` : ""}`;
  }

  function viewProtestForm(L) {
    const open = S.leagues.filter((l) => protestCfg(l).enabled);
    if (!open.length) { S.pv.mode = "list"; return viewProtestList(L); }
    if (!S.pf) S.pf = { chosen: open.length === 1 && open[0].id === L.id, rid: "", by: "", byNum: "", against: "", againstNum: "", kind: "", lap: "", replay: "", descr: "", multi: false, ags: [] };
    const F = S.pf, cfg = protestCfg(L);
    const sel = (v, cur) => (String(v) === String(cur) ? "selected" : "");
    const leagueSel = `<label class="fld s4"><span>Løpsserie</span><select id="pfLeague" data-chg="pform.league" required class="${F.chosen ? "" : "attn"}">
        ${F.chosen ? "" : `<option value="">Velg løpsserie…</option>`}${open.map((l) => `<option value="${esc(l.id)}" ${F.chosen && l.id === L.id ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label>`;
    const head = `<section class="panel pform"><p class="small"><button class="linkbtn" data-act="pList">← Alle protester</button></p>
      <h2>Send inn protest</h2>
      <p class="muted small">Du trenger ikke å logge inn. En protest eller anke koster én av førerens ${cfg.perRound} protester for runden. Svar på en sak teller ikke som protest. En protest som fører fram, gis tilbake. Video legges ved som lenke (YouTube, Streamable, Google Drive e.l.)${cfg.enabled && needVideoOk(L) ? " eller lastes opp som fil" : ""}.</p>`;
    if (!F.chosen || !cfg.enabled) return head + `<form class="formgrid" onsubmit="return false">${leagueSel}<p class="muted s4">Velg løpsserien hendelsen skjedde i. Det finnes flere serier, så sjekk at du velger riktig.</p></form></section>`;
    const keys = raceOpts(L);
    if (!F.rid || !keys.find((x) => x.id === F.rid)) F.rid = keys.length ? keys[keys.length - 1].id : "";
    if (!F.kind) F.kind = cfg.kinds[0] || "";
    const k = keys.find((x) => x.id === F.rid);
    const drv = k ? raceDrivers(k.id) : [];
    const isRC = S.canSteward && RC.includes(F.by);
    if (F.by && !isRC && !drv.find((d) => d.id === F.by)) F.by = "";
    F.ags = (F.ags || []).filter((id) => id !== F.by && drv.find((d) => d.id === id));
    if (F.against && !drv.find((d) => d.id === F.against)) F.against = "";
    if (k && F.by && !isRC) needQuota(L, k.round, F.by);
    const q = k && F.by && !isRC ? S.quota[quotaKey(k.round, F.by)] : null;
    const dl = k ? CORE.protestDeadline(L, k.round) : null;
    const late = !isRC && dl && Date.now() > dl;
    const opt = (d, cur, skip) => (d.id === skip ? "" : `<option value="${esc(d.id)}" ${sel(d.id, cur)}>${d.num ? "#" + esc(d.num) + " " : ""}${esc(d.name)}</option>`);
    return head + `<form data-form="protest" class="formgrid">
        ${leagueSel}
        <label class="fld s4"><span>Løp</span><select id="pfRid" data-chg="pform.rid" required>${keys.length ? keys.map((x) => `<option value="${x.id}" ${sel(x.id, F.rid)}>${esc(x.name)}</option>`).join("") : `<option value="">Ingen løp med resultat ennå</option>`}</select></label>
        <label class="fld s4"><span>Protest av</span><select id="pfBy" data-chg="pform.by" required><option value="">Velg…</option>${S.canSteward ? `<optgroup label="Arrangør / steward">${RC.map((x) => `<option value="${x}" ${sel(x, F.by)}>${x}</option>`).join("")}</optgroup><optgroup label="Førere">` : ""}${drv.map((d) => opt(d, F.by)).join("")}${S.canSteward ? "</optgroup>" : ""}</select></label>
        <label class="chk s4"><input type="checkbox" data-chg="pform.multi" ${F.multi ? "checked" : ""} /> Gjelder protesten flere førere?</label>
        ${F.multi ? `<div class="fld s4"><span>Protest mot (kryss av alle det gjelder)</span><div class="wholist">${drv.filter((d) => d.id !== F.by).map((d) => `<label class="chk"><input type="checkbox" data-chg="pform.ag" data-id="${esc(d.id)}" ${F.ags.includes(d.id) ? "checked" : ""} /> ${d.num ? "#" + esc(d.num) + " " : ""}${esc(d.name)}</label>`).join("")}</div><span class="hint">${F.ags.length} valgt. Stewards avgjør saken samlet og velger hvem som eventuelt får straff.</span></div>`
          : `<label class="fld s4"><span>Protest mot</span><select id="pfAgainst" data-chg="pform.against" required><option value="">Velg fører…</option>${drv.map((d) => opt(d, F.against, F.by)).join("")}</select></label>`}
        <label class="fld s4"><span>Hendelsestype</span><select id="pfKind" data-chg="pform.kind">${cfg.kinds.map((x) => `<option ${sel(x, F.kind)}>${esc(x)}</option>`).join("")}</select></label>
        ${isRC ? "" : `<label class="fld s2"><span>Ditt bilnummer</span><input id="pfByNum" data-chg="pform.byNum" value="${esc(F.byNum)}" inputmode="numeric" maxlength="10" /></label>`}
        ${F.multi ? "" : `<label class="fld s2"><span>Protestert bilnummer</span><input id="pfAgainstNum" data-chg="pform.againstNum" value="${esc(F.againstNum)}" inputmode="numeric" maxlength="10" /></label>`}
        <label class="fld s2"><span>${LAP}</span><input id="pfLap" data-chg="pform.lap" type="number" min="0" max="999" inputmode="numeric" value="${esc(F.lap)}" required /></label>
        <label class="fld s2"><span>Replay-tid (valgfritt)</span><input id="pfReplay" data-chg="pform.replay" class="mono" value="${esc(F.replay)}" placeholder="mm:ss" maxlength="20" /></label>
        <div class="s4 quota"><span>Protester igjen i runden: <b>${isRC ? "ingen grense eller frist for " + esc(F.by) : !F.by ? "velg fører" : q == null ? "…" : q + " av " + cfg.perRound}</b></span><span>Runde og replay-tid finner du i iRacing-replayen (klokken nederst).</span></div>
        <label class="fld s4"><span>Beskrivelse</span><textarea id="pfDescr" data-chg="pform.descr" maxlength="4000" required placeholder="Kort og saklig: hva skjedde, og hvem gjorde hva?">${esc(F.descr)}</textarea></label>
        ${videoField(L, F)}
        <label class="hp" aria-hidden="true">Nettside <input id="pfWebsite" tabindex="-1" autocomplete="off" /></label>
        ${late ? `<p class="error s4">Protestfristen for dette løpet gikk ut ${fmtDate(dl, true)}.</p>` : ""}
        ${q === 0 ? `<p class="error s4">${esc(driverName(F.by))} har ingen protester igjen i denne runden.</p>` : ""}
        <div class="row s4 formbtns"><button class="btn primary" type="submit" ${late || q === 0 || !k || S.busy === "protest" ? "disabled" : ""}>${uplText(S.busy === "protest" ? "Sender…" : "Send inn protest")}</button><button class="btn ghost" type="button" data-act="pList">Avbryt</button></div>
      </form></section>`;
  }

  /** Svarfrist for den det protesteres mot. early = fristen er ikke ute, og noen har ikke svart (bare riktig for stewards). */
  function respInfo(L, p) {
    const r = CORE.responseStatus(L, p, S.pevents); if (!r) return null;
    const names = (ids) => ids.map((id) => driverName(id, (accused(p).find((a) => a.id === id) || {}).name || p.by_name || "")).join(", ");
    const missing = r.ids.filter((id) => !r.answered.includes(id));
    return { at: r.at, over: Date.now() > r.at, who: names(r.ids), answered: names(r.answered), missing: names(missing), early: Date.now() <= r.at && missing.length > 0 };
  }
  function respBox(L, p) {
    const r = respInfo(L, p); if (!r) return "";
    return `<div class="note respbox"><div>${r.over ? `<p>Svarfristen gikk ut ${fmtDate(r.at, true)}. Svar og bevis tas fortsatt imot til saken er avgjort.</p>`
      : `<p><b>Svarfrist:</b> <span>${fmtDate(r.at, true)}</span></p><p><span>Gjelder:</span> <span data-notr>${esc(r.who)}</span></p><p>Send inn din versjon med «Legg til svar / bevis». Der kan du også legge ved video.</p>`}
      ${S.canSteward ? `${r.answered ? `<p><b>Har svart:</b> <span data-notr>${esc(r.answered)}</span></p>` : ""}${r.missing ? `<p><b>Har ikke svart:</b> <span data-notr>${esc(r.missing)}</span></p>` : ""}` : ""}</div></div>`;
  }

  function viewCase(L, p) {
    const by = driverName(p.by_driver, p.by_name), ag = driverName(p.against_driver, p.against_name);
    const nb = p.by_num || driverNum(p.by_driver), na = p.against_num || driverNum(p.against_driver);
    const d = p.decision;
    const evs = S.pevents.filter((e) => e.protest_id === p.id);
    const canAppeal = p.status === "decided" && p.appeal_until && Date.now() < new Date(p.appeal_until).getTime();
    const canRespond = isOpen(p);
    if (canRespond || canAppeal) needVideoOk(L); // spør før skjemaet åpnes
    const R = S.reply && S.reply.id === p.id ? S.reply : null;
    if (R && R.kind === "appeal" && R.driver) needQuota(L, p.round, R.driver);
    const rq = R && R.driver ? S.quota[quotaKey(p.round, R.driver)] : null;
    const kindName = { submitted: "Protest sendt inn", response: "Svar / nytt bevis", appeal: "Anke sendt inn", review: "Under behandling", decision: "Avgjørelse publisert", refund: "Protest gitt tilbake", closed: "Saken er lukket", reopened: "Saken er gjenåpnet", note: "Notat", draft: "Utkast til avgjørelse lagret", assess: "Vurdering lagt inn" };
    const decBox = d ? `<div class="decision ${p.status === "appealed" ? "old" : ""}">
        <h3>${p.status === "appealed" ? "Avgjørelse (anket)" : "Stewardenes avgjørelse"}</h3>
        <div class="out">${d.per ? decDrivers(p).map((w) => `<div class="perline"><span>${esc(w.name)}</span> ${w.outcome === "pen" ? w.pens.map((x) => `<span class="penpill">${esc(penLong(x))}</span>`).join(" ") : `<span class="badge">${esc(OUTCOME[w.outcome])}</span>`}</div>`).join("") : esc(outcomeText(d))}</div>
        <dl class="kv">${!d.per && (d.outcome === "pen" || d.outcome === "warn") ? `<dt>Gjelder</dt><dd>${esc(decDriverName(p))}</dd>` : ""}
          ${d.rule ? `<dt>Regel</dt><dd>${esc(d.rule)}</dd>` : ""}
          ${d.outcome === "pen" ? `<dt>Lagt inn i resultat</dt><dd>${d.apply ? (isDone(p) ? `Ja, R${p.round} ${esc(raceLabel(L, p.race))} – resultater og standings er oppdatert` : "Nei, ikke mens saken er åpen") : "Nei"}</dd>` : ""}
          <dt>Utfall for innsender</dt><dd>${d.outcome === "pen" || d.outcome === "warn" ? "Protesten førte fram" : d.outcome === "rejected" ? "Protesten ble avvist" : "Protesten førte ikke fram"}${d.refund ? " (protesten gis tilbake)" : ""}</dd></dl>
        ${d.reason ? `<p class="reason">${esc(d.reason)}</p>` : ""}</div>` : "";
    const stew = S.canSteward ? `<div class="adminbar"><div class="lbl">Stewards</div>
        ${isOpen(p) ? `<button class="btn sm" data-act="pAssess">${myAssess(p) ? "Endre min vurdering" : "Behandle saken"}</button>` : ""}
        ${isOpen(p) ? `<button class="btn sm primary" data-act="pDecide">${d && p.status !== "appealed" ? "Endre avgjørelse" : "Avgjør sak"}</button>` : ""}
        ${isOpen(p) ? `<p class="muted small" style="width:100%;margin:0">«Behandle saken»: hver steward legger inn sin vurdering. «Avgjør sak»: når stewardene som skal uttale seg, har gjort det. ${assessments(p).length ? assessments(p).length + (assessments(p).length === 1 ? " vurdering" : " vurderinger") + " så langt." : "Ingen vurderinger ennå."}</p>` : ""}
        ${p.status === "decided" ? `<button class="btn sm" data-act="pStatus" data-v="closed">Lukk sak</button>` : ""}
        ${isDone(p) ? `<button class="btn sm" data-act="pStatus" data-v="reopened">Gjenåpne</button>` : ""}
        ${S.canWrite ? (S.confirm === "delCase:" + p.id ? `<span class="confirm">Slette saken for godt? <button class="btn sm danger" data-act="delCase">Slett</button><button class="btn sm ghost" data-act="cancelConfirm">Avbryt</button></span>` : `<button class="btn sm ghost" data-act="askDelCase" title="For spam eller feil innsending">Slett sak</button>`) : ""}
        ${isDone(p) && d && d.outcome === "pen" && d.apply ? `<p class="muted small" style="width:100%;margin:0">Gjenåpner du saken, tas straffen ut av resultatet til saken er avgjort på nytt.</p>` : ""}</div>` : "";
    const replyForm = R ? `<form class="panel" data-form="reply"><h3>${R.kind === "appeal" ? "Anke avgjørelsen" : "Legg til svar eller bevis"}</h3>
        <p class="muted small">${R.kind === "appeal" ? `En anke koster én protest${R.driver ? ` (${esc(driverName(R.driver))} har ${rq == null ? "…" : rq} igjen i runden)` : ""}, og gis tilbake hvis den fører fram. Anken vises i sakshistorikken.` : "Svaret vises for alle i sakshistorikken."} Bare førerne i saken kan svare eller anke.</p>
        <label class="fld"><span>Hvem er du?</span><select id="rpDriver" data-chg="reply.driver" required><option value="">Velg…</option>
          ${[[p.by_driver, by], ...accused(p).map((a) => [a.id, a.name])].filter((x) => x[0]).map(([id, n]) => `<option value="${esc(id)}" ${R.driver === id ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
        <label class="fld"><span>Tekst</span><textarea id="rpText" required maxlength="4000" style="font-family:var(--body);font-size:15px;min-height:100px">${esc(R.text || "")}</textarea></label>
        ${videoField(L, R)}
        <div class="row" style="justify-content:flex-end"><button class="btn ghost" type="button" data-act="replyCancel">Avbryt</button><button class="btn primary" type="submit" ${S.busy === "reply" || (R.kind === "appeal" && rq === 0) ? "disabled" : ""}>${uplText(R.kind === "appeal" ? "Send anke" : "Send")}</button></div></form>` : "";
    return `<div class="viewhead"><div><p class="small"><button class="linkbtn" data-act="pList">← Alle protester</button></p>
        <h2>Sak #${p.no} · R${p.round} ${esc(raceLabel(L, p.race))}</h2><p class="muted">Sendt inn ${fmtDate(p.created_at, true)}</p></div><div class="tools">${statusBadge(p)}</div></div>
      <div class="detail"><div>
        <div class="panel"><div class="vs">
          <div><div class="lbl">Sendt inn av</div><div class="drvn">${nb ? `<span class="n">#${esc(nb)}</span>` : ""}${esc(by)}</div></div>
          <div class="mid">MOT</div>
          <div><div class="lbl">Protest mot</div>${agHtml(p)}</div></div>
          <h3>Hendelse</h3>
          <p class="meta">R${p.round} ${esc(trackOf(L, p.round))} · ${esc(raceLabel(L, p.race))}${p.lap != null ? " · " + LAP + " " + p.lap : ""}${p.replay ? " · Replay " + esc(p.replay) : ""}${p.place ? " · " + esc(p.place) : ""}</p>
          ${p.kind ? `<p><span class="badge">${esc(p.kind)}</span></p>` : ""}
          <p class="descr">${esc(p.descr)}</p></div>
        ${videoBlocks(p.video) ? `<div class="panel"><h3>Video</h3>${videoBlocks(p.video)}</div>` : ""}
        ${decBox}
        ${p.status === "decided" && p.appeal_until ? `<p class="callout">${Date.now() < new Date(p.appeal_until).getTime() ? `Ankefrist: ${fmtDate(p.appeal_until, true)}. En anke koster én protest, og gis tilbake hvis den fører fram.` : `Ankefristen gikk ut ${fmtDate(p.appeal_until, true)}.`}</p>` : ""}
        ${p.status === "decided" && !p.appeal_until && d && d.prev ? `<p class="callout">Anken er behandlet. Avgjørelsen er endelig.</p>` : ""}
        ${respBox(L, p)}
        ${(canAppeal || canRespond) && !R ? `<div class="row" style="margin-top:0">${canAppeal ? `<button class="btn" data-act="reply" data-v="appeal">Anke avgjørelsen</button>` : ""}${canRespond ? `<button class="btn" data-act="reply" data-v="response">Legg til svar / bevis</button>` : ""}</div>` : ""}
        ${replyForm}
      </div><div>
        ${stew}
        ${S.canSteward && S.assess && S.assess.id === p.id ? assessForm(p) : ""}
        ${S.canSteward ? assessList(p) : ""}
        <div class="panel"><h3>Sakshistorikk</h3><ul class="hist">
          ${evs.map((e) => `<li><div class="when">${fmtDate(e.at)} · ${esc(authorLabel(e))}</div><b>${esc(kindName[e.kind] || e.kind)}</b>${e.private ? `<span class="priv">Bare stewards</span>` : ""}
            ${e.kind === "draft" || e.kind === "assess" ? draftText(e) : e.text ? `<div class="muted evtext">${esc(e.text)}</div>` : ""}${videoLinks(e.video)}
            ${e.token ? `<div class="muted small">Protester: ${e.token > 0 ? "+" : ""}${e.token}</div>` : ""}</li>`).join("") || `<li class="muted">Ingen hendelser ennå.</li>`}
        </ul></div>
      </div></div>`;
  }

  /** Effekt av en tenkt avgjørelse: sammenligner løp og standings med og uten straffen. */
  function decisionPreview(L, p, D) {
    const res = S.results["r" + p.round + "-" + p.race]; if (!res) return "";
    const base = pensByRid();
    Object.keys(base).forEach((k) => (base[k] = base[k].filter((x) => x.case !== p.no)));
    const next = JSON.parse(JSON.stringify(base));
    const items = formItems(p, D).map((w) => ({ ...w, key: CORE.norm(driverName(w.id, "")) })).filter((w) => w.key);
    const keys = items.map((w) => w.key);
    if (D.apply) items.forEach((w) => w.outcome === "pen" && w.pens.forEach((x) => (next[res.id] = next[res.id] || []).push({ key: w.key, t: x.t, v: x.v, case: p.no })));
    const dm = driverMap();
    const a = CORE.computeRace(res, L, dm, base[res.id]), b = CORE.computeRace(res, L, dm, next[res.id]);
    const sa = CORE.computeStandings(L, S.results, S.drivers, "all", base), sb2 = CORE.computeStandings(L, S.results, S.drivers, "all", next);
    const changed = b.filter((r) => { const o = a.find((x) => x.key === r.key); return o && (o.cpos !== r.cpos || o.pts !== r.pts || o.dq !== r.dq); });
    if (!changed.length) return `<p class="muted small">Ingen endring i resultatet.</p>`;
    const pl = (r) => (r.dq ? "DSQ" : r.cpos + ".");
    return `<table class="eff"><tr><th></th><th>Plass i løpet</th><th>Poeng i løpet</th><th>Standings</th></tr>
      ${changed.slice(0, 8).map((r) => { const o = a.find((x) => x.key === r.key); const s0 = sa.rows.find((x) => x.key === r.key), s1 = sb2.rows.find((x) => x.key === r.key);
        return `<tr><td>${keys.includes(r.key) ? "<b>" + esc(r.name) + "</b>" : esc(r.name)}</td><td>${pl(o)} → <b>${pl(r)}</b></td><td>${fmtPts(o.pts)} → <b>${fmtPts(r.pts)}</b></td>
          <td>${s0 && s1 ? `${fmtPts(s0.total)} → <b>${fmtPts(s1.total)} p</b> (${s0.pos !== s1.pos ? s0.pos + ". → " : ""}${s1.pos}.)` : ""}</td></tr>`; }).join("")}</table>
      ${changed.length > 8 ? `<p class="muted small">… og ${changed.length - 8} til.</p>` : ""}`;
  }

  /** Lagret regeltekst → valg i menyen + fritekst for «99 Annet». */
  function ruleInit(L, rule) {
    const r = (rule || "").trim(), list = CORE.protestRules(L), O = CORE.RULE_OTHER;
    if (!r) return { ruleSel: "", ruleOther: "" };
    if (list.includes(r)) return { ruleSel: r, ruleOther: "" };
    if (r.toLowerCase().startsWith(O.toLowerCase())) return { ruleSel: O, ruleOther: r.slice(O.length).replace(/^[\s:·–-]+/, "") };
    return { ruleSel: O, ruleOther: r };
  }
  function ruleText(D) {
    if (D.ruleSel !== CORE.RULE_OTHER) return D.ruleSel || "";
    const o = (D.ruleOther || "").trim();
    return CORE.RULE_OTHER + (o ? ": " + o : "");
  }
  /** Navn på steward/arrangør som laget hendelsen (bare internt). */
  const staffName = (e) => (S.staff && e.user_id && S.staff.get(e.user_id)) || "en steward";
  /** Utad står det «Stewards»; internt «Steward · Navn». */
  function authorLabel(e) {
    const a = e.author || "";
    const n = S.canSteward && S.staff && e.user_id && S.staff.get(e.user_id);
    if (!n || !["Stewards", "Race Control"].includes(a)) return a;
    return (a === "Stewards" ? "Steward" : a) + " · " + n;
  }
  const draftData = (e) => { try { return JSON.parse(e.text); } catch (x) { return null; } };
  function draftText(e) {
    const j = draftData(e); if (!j) return "";
    return `<div class="muted evtext">${esc(j.sum || "")}${j.d && j.d.note ? "\nNotat: " + esc(j.d.note) : ""}${j.comment ? "\n" + esc(j.comment) : ""}</div>`;
  }
  const SUG = { nfa: "Ingen videre handling", warn: "Advarsel", pen: "Straff", rejected: "Avvist (ugyldig protest)" };
  /** Siste vurdering per steward siden siste avgjørelse, gjenåpning eller anke. */
  function assessments(p) {
    const by = new Map();
    for (const e of S.pevents.filter((x) => x.protest_id === p.id)) {
      if (["decision", "reopened", "appeal"].includes(e.kind)) by.clear();
      else if (e.kind === "assess") { const j = draftData(e); if (j) by.set(e.user_id || e.id, { e, ...j }); }
    }
    return [...by.values()];
  }
  const myAssess = (p) => { const me = S.session && S.session.user && S.session.user.id; return assessments(p).find((a) => a.e.user_id === me) || null; };
  function assessList(p) {
    const list = assessments(p); if (!list.length) return "";
    return `<div class="panel"><h3>Stewardenes vurderinger</h3><p class="muted small">Bare stewards ser dette.</p><ul class="hist">
      ${list.map((a) => `<li><div class="when">${fmtDate(a.e.at)} · ${esc(staffName(a.e))}</div><b>${esc(SUG[a.sug] || a.sug || "")}${a.pen ? " · " + esc(a.pen) : ""}</b>
        ${a.comment ? `<div class="muted evtext">${esc(a.comment)}</div>` : ""}</li>`).join("")}</ul></div>`;
  }
  function assessForm(p) {
    const A = S.assess;
    return `<form class="panel" data-form="assess"><h3>Min vurdering</h3>
      <p class="muted small">Bare stewards ser vurderingene. Du kan endre din senere. Saken avgjøres med «Avgjør sak».</p>
      <label class="fld"><span>Forslag til utfall</span><select id="asSug" required><option value="">Velg…</option>${Object.entries(SUG).map(([k, t]) => `<option value="${k}" ${A.sug === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label class="fld"><span>Forslag til straff (valgfritt)</span><input id="asPen" maxlength="200" value="${esc(A.pen || "")}" placeholder="F.eks. 5 sekunder, eller 3 poeng" /></label>
      <label class="fld"><span>Vurdering</span><textarea id="asComment" maxlength="4000" style="font-family:var(--body);font-size:15px;min-height:90px" placeholder="Hva du ser i videoen, og hvorfor">${esc(A.comment || "")}</textarea></label>
      <div class="row" style="justify-content:flex-end"><button class="btn ghost" type="button" data-act="assessCancel">Avbryt</button><button class="btn primary" type="submit" ${S.busy ? "disabled" : ""}>Lagre vurdering</button></div></form>`;
  }
  /** Siste utkast etter siste publiserte avgjørelse eller gjenåpning, ellers null. */
  function latestDraft(p) {
    if (!S.canSteward) return null;
    const evs = S.pevents.filter((e) => e.protest_id === p.id);
    let last = null;
    for (const e of evs) { if (e.kind === "draft") last = e; else if (["decision", "reopened", "appeal"].includes(e.kind)) last = null; }
    const j = last && draftData(last);
    return j && j.d ? { e: last, d: j.d } : null;
  }
  function viewDecide(L, p) {
    const by = driverName(p.by_driver, p.by_name), ag = accusedText(p);
    const dr = latestDraft(p);
    if ((!S.dec || S.dec.id !== p.id) && dr) { S.dec = { ...dr.d, id: p.id }; }
    if (!S.dec || S.dec.id !== p.id) {
      const d = p.decision || {};
      const ps = decPens(d), f = (t) => ps.find((x) => x.t === t);
      const had = CORE.decisionDrivers(d).map((w) => w.id).filter(Boolean);
      const each = {};
      if (d.per) CORE.decisionFor(d).forEach((w) => { if (!w.id) return; const g = (t) => w.pens.find((x) => x.t === t);
        each[w.id] = { o: w.outcome, pts: w.pens.length ? !!g("pts") : true, ptsV: g("pts") ? g("pts").v : 5, time: !!g("time"), timeV: g("time") ? g("time").v : 5, dsq: !!g("DSQ") }; });
      S.dec = { id: p.id, per: !!d.per, each, outcome: d.per && d.outcome === "nfa" ? "pen" : d.outcome || "pen", drivers: had.length ? had : accused(p).length === 1 && p.against_driver ? [p.against_driver] : [],
        pts: ps.length ? !!f("pts") : true, ptsV: f("pts") ? f("pts").v : 5, time: !!f("time"), timeV: f("time") ? f("time").v : 5, dsq: !!f("DSQ"),
        ...ruleInit(L, d.rule), reason: d.reason || "", apply: d.apply !== false, refund: d.refund != null ? d.refund : true };
    }
    const D = S.dec;
    const penBtn = (f, label) => `<button type="button" class="${D[f] ? "on" : ""}" data-act="decPen" data-v="${f}" aria-pressed="${D[f] ? "true" : "false"}">${D[f] ? "✓ " : ""}${label}</button>`;
    const radio = (field, v, label) => `<button type="button" class="${D[field] === v ? "on" : ""}" data-act="decSet" data-f="${field}" data-v="${v}">${label}</button>`;
    const inRes = new Set(((S.results["r" + p.round + "-" + p.race] || {}).rows || []).map((r) => CORE.norm(r.name)));
    const accIds = accused(p).map((a) => a.id).filter(Boolean);
    const whoIds = [...new Set(accIds.concat(D.drivers))];
    const others = S.drivers.filter((d) => inRes.has(CORE.norm(d.name)) && !whoIds.includes(d.id)).sort((a, b) => a.name.localeCompare(b.name, "nb"));
    const whoList = whoIds.map((id) => `<label class="chk"><input type="checkbox" data-chg="dec.who" data-id="${esc(id)}" ${D.drivers.includes(id) ? "checked" : ""} /> ${driverNum(id) ? "#" + esc(driverNum(id)) + " " : ""}${esc(driverName(id, ""))}${accIds.includes(id) ? "" : ` <span class="muted small">(ikke med i protesten)</span>`}</label>`).join("");
    const addSel = `<select data-chg="dec.add" aria-label="Legg til fører"><option value="">+ Legg til annen fører fra løpet…</option>${others.map((d) => `<option value="${esc(d.id)}">${d.num ? "#" + esc(d.num) + " " : ""}${esc(d.name)}</option>`).join("")}</select>`;
    const target = p.status === "appealed" ? driverName(p.appeal_by, "den som anket") : by;
    const who = D.outcome === "pen" || D.outcome === "warn";
    const rs = respInfo(L, p), askEarly = rs && rs.early && S.confirm === "early:" + p.id;
    const per = perOn(p, D), anyPen = formItems(p, D).some((w) => w.outcome === "pen");
    const card = (id) => {
      const e = eachOf(D, id);
      const ob = (v, label) => `<button type="button" class="${e.o === v ? "on" : ""}" data-act="decEach" data-id="${esc(id)}" data-f="o" data-v="${v}">${label}</button>`;
      const pb = (f, label) => `<button type="button" class="${e[f] ? "on" : ""}" data-act="decEach" data-id="${esc(id)}" data-f="${f}" aria-pressed="${e[f] ? "true" : "false"}">${e[f] ? "✓ " : ""}${label}</button>`;
      return `<div class="drvcard"><div class="nm"><b>${driverNum(id) ? "#" + esc(driverNum(id)) + " " : ""}${esc(driverName(id, ""))}</b>${accIds.includes(id) ? "" : ` <span class="muted small">(ikke med i protesten)</span>`}
        <div class="seg radio sm">${ob("nfa", "Ingen reaksjon")}${ob("warn", "Advarsel")}${ob("pen", "Straff")}</div></div>
        ${e.o === "pen" ? `<div class="seg radio sm">${pb("pts", "Poengtrekk")}${pb("time", "Tidsstraff")}${pb("dsq", "DSQ fra løpet")}</div>
          ${(e.pts || e.time) && !e.dsq ? `<div class="line">${e.pts ? `<label><span>Poeng</span> <input type="number" min="0" step="1" class="num" value="${esc(e.ptsV)}" data-chg="decEach.ptsV" data-id="${esc(id)}" aria-label="Poeng som trekkes" /></label>` : ""}${e.time ? `<label><span>Sekunder</span> <input type="number" min="0" step="1" class="num" value="${esc(e.timeV)}" data-chg="decEach.timeV" data-id="${esc(id)}" aria-label="Sekunder lagt til løpstiden" /></label>` : ""}</div>` : ""}
          ${!formPens(e).length ? `<p class="error">Velg minst én straff med et tall over 0.</p>` : ""}`
        : `<p class="muted small">${e.o === "warn" ? "Advarsel, ingen endring i resultatet." : "Ingen reaksjon for denne føreren."}</p>`}</div>`;
    };
    return `<section class="panel" style="max-width:780px">
      <p class="small"><button class="linkbtn" data-act="openCase" data-no="${p.no}">← Tilbake til sak #${p.no}</button></p>
      <h2>${p.status === "appealed" ? "Behandle anke i" : "Avgjør"} sak #${p.no}</h2>
      <p class="muted">R${p.round} ${esc(raceLabel(L, p.race))}${p.lap != null ? " · " + LAP + " " + p.lap : ""} · ${esc(by)} mot ${esc(ag)}${p.kind ? `<span> · ${esc(p.kind)}</span>` : ""}</p>
      ${dr ? `<div class="status prov"><b>Utkast</b><span>Lagret av ${esc(staffName(dr.e))}, ${fmtDate(dr.e.at, true)}. Ikke publisert ennå. Førere og publikum ser bare «Under behandling».</span></div>` : ""}
      ${rs && rs.missing ? `<div class="status prov"><b>${rs.early ? "Svarfristen er ikke ute" : "Mangler svar"}</b><span><span>Har ikke svart:</span> <span data-notr>${esc(rs.missing)}</span>. <span>${rs.early ? `Svarfrist: ${fmtDate(rs.at, true)}` : `Svarfristen gikk ut ${fmtDate(rs.at, true)}.`}</span></span></div>` : ""}
      ${assessments(p).length ? assessList(p) : `<p class="callout">Ingen stewards har lagt inn vurdering ennå. Bruk «Behandle saken» først hvis flere skal uttale seg.</p>`}
      <form data-form="decide">
      <div class="fld"><span>Utfall</span><div class="seg radio">${radio("outcome", "nfa", "Ingen videre handling")}${radio("outcome", "warn", "Advarsel")}${radio("outcome", "pen", "Straff")}${radio("outcome", "rejected", "Avvist (ugyldig protest)")}</div></div>
      ${who ? `<div class="fld"><span>${per ? "Avgjørelse per fører" : `Hvem får ${D.outcome === "pen" ? "straffen" : "advarselen"}${whoIds.length > 1 ? " (kryss av, lik avgjørelse for alle som krysses av)" : ""}`}</span>
        ${whoIds.length > 1 ? `<label class="chk pertoggle"><input type="checkbox" data-chg="dec.per" ${per ? "checked" : ""} /> Ulik avgjørelse per fører</label>` : ""}
        ${per ? whoIds.map(card).join("") : `<div class="wholist">${whoList}</div>`}${addSel}</div>` : ""}
      ${D.outcome === "pen" && !per ? `<div class="fld"><span>Straff (velg én eller flere)</span><div class="seg radio">${penBtn("pts", "Poengtrekk")}${penBtn("time", "Tidsstraff")}${penBtn("dsq", "DSQ fra løpet")}</div></div>
        ${D.pts && !D.dsq ? `<label class="fld inline"><span>Poeng som trekkes</span><input type="number" min="0" step="1" class="num" value="${esc(D.ptsV)}" data-chg="dec.ptsV" /></label>` : ""}
        ${D.time && !D.dsq ? `<label class="fld inline"><span>Sekunder lagt til løpstiden</span><input type="number" min="0" step="1" class="num" value="${esc(D.timeV)}" data-chg="dec.timeV" /></label>` : ""}
        ${D.dsq ? `<p class="muted small">DSQ gir 0 poeng i løpet, så poengtrekk og tidsstraff kan ikke kombineres med den.</p>` : ""}
        ${!formPens(D).length ? `<p class="error">Velg minst én straff med et tall over 0.</p>` : ""}` : ""}
      <label class="fld"><span>Regel${who ? "" : " (valgfritt)"}</span><select data-chg="dec.ruleSel" ${who ? "required" : ""}><option value="">Velg regel…</option>${CORE.protestRules(L).map((x) => `<option ${x === D.ruleSel ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
      ${D.ruleSel === CORE.RULE_OTHER ? `<label class="fld"><span>Hvilken regel?</span><input value="${esc(D.ruleOther)}" data-chg="dec.ruleOther" maxlength="200" placeholder="Beskriv regelen eller punktet i regelheftet" required /></label>` : ""}
      <label class="fld"><span>Begrunnelse (vises offentlig)</span><textarea data-chg="dec.reason" maxlength="4000" style="font-family:var(--body);font-size:15px;min-height:80px">${esc(D.reason)}</textarea></label>
      <label class="fld"><span>Internt notat (bare stewards, publiseres ikke)</span><textarea data-chg="dec.note" maxlength="2000" style="font-family:var(--body);font-size:15px;min-height:60px" placeholder="Til de andre stewardene, f.eks. hva som gjenstår før saken kan publiseres">${esc(D.note || "")}</textarea></label>
      ${anyPen ? `<div class="applybox"><label class="chk"><input type="checkbox" data-chg="dec.apply" ${D.apply ? "checked" : ""} /> Legg straffen inn i resultatet for R${p.round} ${esc(raceLabel(L, p.race))}</label>
        ${D.apply ? `<div class="effect"><div class="lbl">Forhåndsvisning av effekten</div>${decisionPreview(L, p, D)}</div>` : ""}
        <span class="muted small">Resultatlisten og standings oppdateres når avgjørelsen publiseres, og straffen vises med lenke til saken.</span></div>` : ""}
      ${p.status !== "appealed" && !p.by_driver ? "" : `<label class="chk"><input type="checkbox" data-chg="dec.refund" ${D.refund ? "checked" : ""} /> ${p.status === "appealed" ? "Anken førte fram" : "Protesten førte fram"} – gi protesten tilbake til ${esc(target)}</label>`}
      ${askEarly ? `<div class="status prov" id="earlyBox"><span>Svarfristen er ikke ute, og ikke alle har svart. Vil du publisere avgjørelsen likevel?</span><span class="grow row" style="margin-top:0"><button class="btn sm ghost" type="button" data-act="cancelConfirm">Vent</button><button class="btn sm danger" type="submit" ${S.busy === "decide" ? "disabled" : ""}>Publiser likevel</button></span></div>` : ""}
      <div class="row" style="justify-content:flex-end"><button class="btn ghost" type="button" data-act="openCase" data-no="${p.no}">Avbryt</button><button class="btn" type="button" data-act="decDraft" ${S.busy ? "disabled" : ""}>Lagre utkast</button><button class="btn primary" type="submit" ${S.busy === "decide" || askEarly ? "disabled" : ""}>Publiser avgjørelse</button></div>
      <p class="muted small" style="text-align:right">«Lagre utkast» lagrer forslaget med ditt navn, slik at andre stewards kan se og endre det. Det er ingen frist for å publisere.</p>
      </form></section>`;
  }

  /* ---------------- import ---------------- */
  // JSON fra iRacing kan ha flere løpsøkter (HEAT 1, FEATURE); I.sess er den som vises og lagres
  const impSessions = (I) => (I.parsed && I.parsed.sessions) || [];
  const impCur = (I) => impSessions(I)[I.sess] || I.parsed;
  const sessMatch = (a, b) => { a = CORE.norm(a); b = CORE.norm(b); return !!a && !!b && (a.startsWith(b) || b.startsWith(a)); };
  function sessForRace(L, I) { const lab = raceLabel(L, I.race); return impSessions(I).findIndex((s) => sessMatch(s.name, lab)); }
  function raceForSess(L, I) { const s = impSessions(I)[I.sess]; const r = s && (L.races || []).find((x) => sessMatch(s.name, x.label)); return r ? r.key : null; }

  function viewImport(L) {
    const I = S.imp;
    const keys = CORE.raceKeys(L);
    if (!I.race || !(L.races || []).find((r) => r.key === I.race)) {
      const free = keys.find((k) => !S.results[k.id]) || keys[0];
      if (free) { I.round = free.round; I.race = free.race; }
    }
    const id = "r" + I.round + "-" + I.race;
    const exists = !!S.results[id];
    const rOpts = (L.rounds || []).map((rd, i) => `<option value="${i + 1}" ${I.round === i + 1 ? "selected" : ""}>Runde ${i + 1}${rd.track ? " · " + esc(rd.track) : ""}</option>`).join("");
    const raOpts = (L.races || []).map((ra) => `<option value="${esc(ra.key)}" ${I.race === ra.key ? "selected" : ""}>${esc(ra.label)}${S.results["r" + I.round + "-" + ra.key] ? " (har resultat)" : ""}</option>`).join("");
    let prev = "";
    if (I.parsed) {
      const dm = driverMap();
      const P = impCur(I), sess = impSessions(I);
      const mism = CORE.raceMismatch(L.races, I.race, P.kind);
      const plan = sessPlan(L, I);
      const planIds = plan ? plan.map((k) => "r" + I.round + "-" + k) : [];
      const planOver = planIds.filter((x) => S.results[x]);
      const rows = P.rows;
      const newOnes = rows.filter((r) => !dm.has(CORE.norm(r.name)));
      const changed = rows.filter((r) => { const d = dm.get(CORE.norm(r.name)); return d && (r.cls === 1 || r.cls === 2) && d.div !== r.cls; });
      const d2 = rows.filter((r) => (r.cls === 1 || r.cls === 2 ? r.cls : (dm.get(CORE.norm(r.name)) || {}).div || 1) === 2).length;
      const dq = rows.filter((r) => r.dq).length;
      const trackNote = !((L.rounds || [])[I.round - 1] || {}).track && P.track ? `<li>Banen for runde ${I.round} settes til «${esc(P.track)}».</li>` : "";
      const allRows = sess.flatMap((s) => s.rows || []), fileClubs = CORE.clubsFrom(allRows), nClub = Object.keys(fileClubs).length;
      const newClubs = Object.keys(fileClubs).filter((k) => (L.clubs || {})[k] !== fileClubs[k]).length;
      const clubNote = nClub ? `Klubb (flagg) for <b>${nClub}</b> førere lagres og brukes i SDK-filene${newClubs ? `, <b>${newClubs}</b> av dem er nye eller endret` : ""}. Med «Oppdater bare klubb» lagres klubbene uten å endre resultatene.`
        : "Filen har ingen klubb. Bare JSON fra iRacing har klubb (flagget), så førerne beholder klubben de har fra før.";
      const sessPick = sess.length > 1 ? `<label class="fld"><span>Filen har ${sess.length} løp. Velg hvilket som skal lagres</span><select data-chg="impSess">${sess.map((s, i) => `<option value="${i}" ${i === I.sess ? "selected" : ""}>${esc(s.name)} · ${s.rows.length} førere${I.saved.includes(i) ? " (lagret)" : ""}</option>`).join("")}</select></label>` : "";
      prev = `<section class="panel"><div class="viewhead"><div><h3>${esc(I.file || "Innlimt tekst")}</h3><p class="muted">${esc(P.format)}${P.track ? " · " + esc(P.track) : ""}${sess.length > 1 ? " · " + esc(P.name) : ""}</p></div></div>${sessPick}
        <ul class="facts"><li><b>${rows.length}</b> førere, <b>${d2}</b> i ${esc((L.d2 && L.d2.name) || "Division 2")}${dq ? `, <b>${dq}</b> diskvalifisert (0 poeng)` : ""}.</li>
        <li>${P.hasClass ? "Divisjon hentes fra «Car Class ID» i filen (1 = Div 1, 2 = Div 2)." : "Filen har ingen «Car Class ID» med 1 eller 2. Divisjon hentes fra førerlisten, og nye førere legges i Div 1."}</li>
        ${newOnes.length ? `<li><b>${newOnes.length}</b> nye førere legges til i førerlisten.</li>` : ""}
        ${changed.length ? `<li><b>${changed.length}</b> førere får ny divisjon fra filen.</li>` : ""}${trackNote}

        ${mism ? `<li class="warn">Filen ser ut til å være <b>${esc(mism)}</b> (${esc(P.kindSrc === "økt" ? "økt" : "poengsystem")} «${esc(P.kind)}»), men du har valgt ${esc(raceLabel(L, I.race))}. Sjekk at du har riktig fil og riktig løp.</li>` : ""}
        ${plan ? `<li>«Lagre alle» lagrer ${sess.map((s, i) => `${esc(s.name)} som R${I.round} ${esc(raceLabel(L, plan[i]))}`).join(" og ")}.${planOver.length ? ` <span class="warnt">${planOver.length === planIds.length ? (planIds.length === 2 ? "Begge" : "Alle") : planOver.map((x) => esc(raceLabel(L, x.split("-").slice(1).join("-")))).join(" og ")} har resultat fra før, som blir erstattet, og straffer som er satt nullstilles.</span>` : ""}</li>` : ""}
        ${exists ? `<li class="warn">Runde ${I.round} ${esc(raceLabel(L, I.race))} har allerede et resultat. Det blir erstattet, og straffer som er satt nullstilles.</li>` : ""}</ul>
        <div class="tablewrap short"><table class="grid res"><thead><tr><th class="pos">Pos</th><th>Fører</th><th class="num">Div</th><th>Bil</th><th class="num">${LAPS}</th><th class="num">Gap</th><th class="num">Beste</th><th>Status</th></tr></thead><tbody>
        ${rows.map((r) => { const d = dm.get(CORE.norm(r.name)); const div = r.cls === 1 || r.cls === 2 ? r.cls : d ? d.div || 1 : 1;
          return `<tr class="${r.dq ? "isdq" : ""}"><td class="pos">${r.pos}</td><td class="name">${esc(r.name)}${d ? "" : ` <span class="tag">ny</span>`}</td><td class="num"><span class="div d${div}">${div}</span></td><td class="car">${esc(r.car)}</td><td class="num">${r.laps}</td><td class="num mono">${esc(r.gap)}</td><td class="num mono">${esc(r.best)}</td><td>${esc(r.out)}</td></tr>`; }).join("")}
        </tbody></table></div>
        <div class="row">${plan ? `<button class="btn primary" data-act="saveAllImport" ${I.busy ? "disabled" : ""}>${I.busy ? "Lagrer…" : "Lagre alle " + sess.length + " løp: " + sess.map((s, i) => esc(raceLabel(L, plan[i]))).join(" og ")}</button>` : ""}
        <button class="btn ${plan ? "" : "primary"}" data-act="saveImport" ${I.busy ? "disabled" : ""}>${I.busy ? "Lagrer…" : (plan ? "Lagre bare R" : "Lagre som R") + I.round + " " + esc(raceLabel(L, I.race))}</button>
        <button class="btn ghost" data-act="clearImport">Velg en annen fil</button></div></section>`;
    }
    return `<div class="viewhead"><div><h2>Importer løp</h2><p class="muted">CSV fra iRaceControl eller iRacing, eller JSON fra iRacing.</p></div></div>
      <section class="panel"><div class="grid2">
        <label class="fld"><span>Runde</span><select data-chg="impRound">${rOpts}</select></label>
        <label class="fld"><span>Løp</span><select data-chg="impRace">${raOpts}</select></label></div>
        <label class="drop" id="drop" for="file"><input type="file" id="file" accept=".csv,.json,.txt" data-chg="file" />
          <b>Slipp resultatfilen her</b><span class="muted">eller klikk for å velge fil (.csv eller .json)</span></label>
        <button class="linkbtn" data-act="togglePaste">${I.paste ? "Skjul tekstfelt" : "Lim inn tekst i stedet"}</button>
        ${I.paste ? `<textarea id="pasteBox" rows="6" placeholder='"Fin Pos","Car ID","Car Type",…'></textarea><button class="btn sm" data-act="parsePaste">Les inn teksten</button>` : ""}
        ${I.err ? `<p class="error">${esc(I.err)}</p>` : ""}</section>${prev}`;
  }

  function bindDrop() {
    const d = $("#drop"); if (!d) return;
    d.addEventListener("dragover", (e) => { e.preventDefault(); d.classList.add("over"); });
    d.addEventListener("dragleave", () => d.classList.remove("over"));
    d.addEventListener("drop", (e) => { e.preventDefault(); d.classList.remove("over"); if (S.tab === "hall") { hedFiles([...e.dataTransfer.files]); return; } const f = e.dataTransfer.files[0]; if (f) readFile(f); });
  }
  function readFile(f) {
    const rd = new FileReader();
    rd.onload = () => parseInto(String(rd.result), f.name);
    rd.onerror = () => { S.imp.err = "Kunne ikke lese filen."; render(); };
    rd.readAsText(f, "utf-8");
  }
  function parseInto(text, name) {
    const I = S.imp; I.err = ""; I.parsed = null; I.file = name; I.sess = 0; I.saved = [];
    try {
      I.parsed = CORE.parseFile(name, text);
      const L = league(); const p = I.parsed;
      if (p.track && L) { const i = (L.rounds || []).findIndex((rd) => rd.track && CORE.norm(p.track).startsWith(CORE.norm(rd.track).split(" – ")[0])); if (i >= 0) I.round = i + 1; }
      if (L && impSessions(I).length > 1) {
        const i = I.race ? sessForRace(L, I) : -1;
        if (i >= 0) I.sess = i; else { const k = raceForSess(L, I); if (k) I.race = k; }
      }
    } catch (e) { I.err = e.message || "Filen kunne ikke leses."; }
    render();
  }

  // Hvilket løp i ligaen hver økt i filen hører til; null hvis ikke alle passer entydig
  function sessPlan(L, I) {
    const sess = impSessions(I);
    if (sess.length < 2) return null;
    const keys = sess.map((s) => { const r = (L.races || []).filter((x) => sessMatch(s.name, x.label)); return r.length === 1 ? r[0].key : null; });
    return keys.every(Boolean) && new Set(keys).size === keys.length ? keys : null;
  }

  async function storeResult(L, I, p, race, dm) {
    const id = "r" + I.round + "-" + race, base = "leagues/" + L.id;
    const multi = impSessions(I).length > 1;
    await S.db.doc(base + "/results/" + id).set({ round: I.round, race, format: p.format, source: (I.file || "Innlimt tekst") + (multi ? " · " + p.name : ""),
      track: p.track || "", date: p.date || "", importedAt: new Date().toISOString(), half: false, pen: {}, rows: p.rows,
      raceTime: p.raceTime || null, raceTimeSrc: p.raceTimeSrc || "", gapLead: true });
    for (const r of p.rows) {
      const d = dm.get(CORE.norm(r.name)); const cls = r.cls === 1 || r.cls === 2 ? r.cls : null;
      if (!d) { const ref = S.db.collection(base + "/drivers").doc(); await ref.set({ name: r.name, num: r.num || "", div: cls || 1, cust: r.cust || null }); dm.set(CORE.norm(r.name), { id: ref.id, name: r.name, div: cls || 1, num: r.num || "", cust: r.cust || null }); }
      else {
        const upd = {};
        if (cls && d.div !== cls) upd.div = cls;
        if (r.num && !d.num) upd.num = r.num;
        if (r.cust && !d.cust) upd.cust = r.cust;
        if (Object.keys(upd).length) { await S.db.doc(base + "/drivers/" + d.id).update(upd); Object.assign(d, upd); }
      }
    }
    return id;
  }

  async function setTrack(L, I, p) {
    if (!((L.rounds || [])[I.round - 1] || {}).track && p.track) {
      const rounds = (L.rounds || []).map((x) => ({ ...x })); rounds[I.round - 1].track = p.track.split(" – ")[0];
      await S.db.doc("leagues/" + L.id).update({ rounds });
      L.rounds = rounds;
    }
  }

  /** Lagrer klubb (iRacing-flagget) per fører i ligaoppsettet. Gir antall førere som fikk ny eller endret klubb. */
  async function saveClubs(L, rows) {
    const add = CORE.clubsFrom(rows), cur = L.clubs || {};
    const changed = Object.keys(add).filter((k) => cur[k] !== add[k]);
    const upd = {};
    if (changed.length) upd.clubs = { ...cur, ...add };
    const irating = CORE.iratingFrom(rows, L.irating);
    if (JSON.stringify(irating) !== JSON.stringify(L.irating || {})) upd.irating = irating;
    if (Object.keys(upd).length) { await S.db.doc("leagues/" + L.id).update(upd); Object.assign(L, upd); }
    return changed.length;
  }
  async function saveClubsOnly() {
    const L = league(), I = S.imp; if (!L || !I.parsed) return;
    const rows = impSessions(I).flatMap((s) => s.rows || []);
    let n = 0;
    const ok = await write(async () => { n = await saveClubs(L, rows); }, null);
    if (ok) toast(n ? `Klubb er oppdatert for ${n} fører${n > 1 ? "e" : ""}. Resultatene er ikke endret.` : "Alle førerne i filen har riktig klubb fra før.");
  }

  function doneImport(id) { const I = S.imp; S.sel = id; S.tab = "results"; I.parsed = null; I.file = ""; I.race = null; I.sess = 0; I.saved = []; }

  async function saveImport() {
    const L = league(), I = S.imp; if (!L || !I.parsed) return;
    I.busy = true; render();
    const p = impCur(I), sess = impSessions(I);
    let id = "";
    const ok = await write(async () => { id = await storeResult(L, I, p, I.race, driverMap()); await setTrack(L, I, p); await saveClubs(L, p.rows); }, "Resultatet er lagret.");
    I.busy = false;
    if (ok) {
      I.saved.push(I.sess);
      const next = sess.findIndex((s, i) => !I.saved.includes(i));
      if (next >= 0) {
        // flere løp i samme fil: bli i Importer med neste løp valgt
        I.sess = next; const k = raceForSess(L, I);
        I.race = k && k !== I.race ? k : ((L.races || []).find((r) => !S.results["r" + I.round + "-" + r.key] && r.key !== I.race) || {}).key || I.race;
        toast("Lagret. Filen har også " + sess[next].name + ", velg løp og lagre det også.");
      } else doneImport(id);
    }
    render();
  }

  // Lagrer alle løpene i filen, hvert som løpet i ligaen med samme navn
  async function saveAllImport() {
    const L = league(), I = S.imp; if (!L || !I.parsed) return;
    const plan = sessPlan(L, I); if (!plan) return;
    I.busy = true; render();
    const sess = impSessions(I);
    let first = "";
    const ok = await write(async () => {
      const dm = driverMap();
      for (let i = 0; i < sess.length; i++) { const id = await storeResult(L, I, sess[i], plan[i], dm); first = first || id; }
      await setTrack(L, I, sess[0]);
      await saveClubs(L, sess.flatMap((s) => s.rows || []));
    }, sess.length + " løp er lagret for runde " + I.round + ".");
    I.busy = false;
    if (ok) doneImport(first);
    render();
  }

  /* ---------------- førere ---------------- */
  /** Discord-ID-er (bare arrangører). S.dIds: null = ikke hentet, false = tabellen finnes ikke, ellers Map. */
  function needDiscordIds() {
    if (!S.canWrite || S.dIds != null || S.dIdsLoading) return;
    S.dIdsLoading = true;
    DATA.discordIds().then((m) => { S.dIds = m || false; }).catch(() => { S.dIds = false; }).then(() => { S.dIdsLoading = false; softRender(); });
  }
  /** Førerdatabasen: alle førere på tvers av ligaene, én rad per navn. Bare arrangører. */
  function driverDb() {
    const m = new Map();
    (S.allDrv || []).forEach((d) => {
      const k = CORE.norm(d.name); if (!k) return;
      const r = m.get(k) || { key: k, name: d.name, leagues: new Set() };
      r.leagues.add(d.league_id); m.set(k, r);
    });
    // ID-er for førere som ikke står i noen liga lenger
    S.dIds.forEach((id, k) => { if (!m.has(k)) m.set(k, { key: k, name: k.replace(/(^|[\s-])(\S)/g, (x, a, b) => a + b.toUpperCase()), leagues: new Set() }); });
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, "nb"));
  }
  const drvSeg = () => !S.canWrite ? "" : `<div class="seg" role="group" aria-label="Førere"><button class="${S.drvAll ? "" : "on"}" data-act="drvMode" data-v="">Denne ligaen</button><button class="${S.drvAll ? "on" : ""}" data-act="drvMode" data-v="all">Førerdatabase</button></div>`;
  function viewDriverDb() {
    if (!S.allDrv && !S.allDrvLoading && !S.allDrvFail) {
      S.allDrvLoading = true;
      DATA.loadAllDrivers().then((x) => { S.allDrv = x; }).catch(() => { S.allDrvFail = true; }).then(() => { S.allDrvLoading = false; softRender(); });
    }
    const head = (sub, tools) => `<div class="viewhead"><div><h2>Førerdatabase</h2><p class="muted">${sub}</p></div><div class="tools">${drvSeg()}${tools || ""}</div></div>`;
    if (S.dIds === false) return head("Alle førere på tvers av ligaene.") + `<div class="empty"><p class="muted">Kunne ikke hente Discord-ID-ene. Sjekk at supabase/discord.sql er kjørt i Supabase, og last siden på nytt.</p></div>`;
    if (S.allDrvFail) return head("Alle førere på tvers av ligaene.") + `<div class="empty"><p class="muted">Kunne ikke hente førerne. Last siden på nytt.</p></div>`;
    if (!S.allDrv || !(S.dIds instanceof Map)) return head("Alle førere på tvers av ligaene.") + `<div class="empty"><div class="spin"></div><p>Henter…</p></div>`;
    const all = driverDb(), q = CORE.norm(S.q), byId = new Map();
    all.forEach((r) => { const id = S.dIds.get(r.key); if (id) byId.set(id, (byId.get(id) || []).concat(r)); });
    const has = all.filter((r) => S.dIds.get(r.key)).length;
    const list = all.filter((r) => (!q || r.key.includes(q)) && (!S.drvMiss || !S.dIds.get(r.key)));
    const rows = list.map((r) => {
      const id = S.dIds.get(r.key) || "", same = id ? byId.get(id).filter((x) => x !== r) : [];
      const lg = S.leagues.filter((l) => r.leagues.has(l.id)).map((l) => esc(l.name)).join(", ");
      return `<tr><td class="name"><span data-notr>${esc(r.name)}</span></td><td class="lg muted small">${lg ? `<span data-notr>${lg}</span>` : "Ingen liga"}</td>
        <td><input class="in dcid" value="${esc(id)}" data-chg="dcId" data-key="${esc(r.key)}" inputmode="numeric" maxlength="20" placeholder="Mangler" aria-label="Discord-ID" />${same.length ? `<p class="error small"><span>Samme ID som</span> <span data-notr>${esc(same.map((x) => x.name).join(", "))}</span></p>` : ""}</td></tr>`;
    }).join("");
    return head(`${has} av ${all.length} førere har Discord-ID.`, `<input type="search" id="q" placeholder="Søk etter fører" value="${esc(S.q)}" data-inp="q" aria-label="Søk" />`)
      + `<p class="muted small">Legg inn Discord-ID én gang per fører, så blir føreren tagget i protestvarsler i alle ligaer. Nye førere kommer hit automatisk ved import. Lagres med en gang, og bare arrangører ser ID-ene.</p>
      <p class="muted small">Slik finner du ID-en: slå på Utviklermodus i Discord (Innstillinger → Avansert), høyreklikk på føreren og velg «Kopier bruker-ID».</p>
      <label class="chk"><input type="checkbox" data-chg="drvMiss" ${S.drvMiss ? "checked" : ""} /> Vis bare førere uten Discord-ID</label>
      ${rows ? `<div class="tablewrap"><table class="grid drv ddb"><thead><tr><th>Navn</th><th>Ligaer</th><th>Discord-ID</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="empty"><p class="muted">${S.drvMiss && !q ? "Alle førere har Discord-ID." : "Ingen treff."}</p></div>`}`;
  }
  function viewDrivers(L) {
    needDiscordIds();
    if (S.canWrite && S.drvAll) return viewDriverDb();
    const dcOn = S.canWrite && S.dIds instanceof Map;
    const counts = {};
    Object.values(S.results).forEach((res) => (res.rows || []).forEach((r) => { const k = CORE.norm(r.name); counts[k] = (counts[k] || 0) + 1; }));
    const q = CORE.norm(S.q);
    const list = S.drivers.filter((d) => !q || CORE.norm(d.name).includes(q)).sort((a, b) => (a.div || 1) - (b.div || 1) || a.name.localeCompare(b.name, "nb"));
    const d2n = (L.d2 && L.d2.name) || "Division 2";
    const n2 = S.drivers.filter((d) => d.div === 2).length;
    const clubOf = (d) => (L.clubs || {})[CORE.clubKey(d.cust, d.name)] || "";
    // iRating (fra JSON-importer) vises bare for innloggede
    const irOn = !!S.session, irMap = L.irating || {};
    const irByName = {}; Object.values(irMap).forEach((x) => { if (x && x.n && (!irByName[x.n] || (x.at || "") >= (irByName[x.n].at || ""))) irByName[x.n] = x; });
    const irOf = (d) => { const x = irMap[CORE.clubKey(d.cust, d.name)] || irByName[CORE.norm(d.name)]; return x && x.v ? x.v : ""; };
    const irTd = (d) => irOn ? `<td class="num">${irOf(d)}</td>` : "";
    const rows = list.map((d) => {
      const conf = S.confirm === "delDrv:" + d.id;
      return S.canWrite ? `<tr><td><input class="in num" value="${esc(d.num || "")}" data-chg="drv" data-f="num" data-id="${d.id}" aria-label="Bilnummer" /></td>
        <td><input class="in" value="${esc(d.name)}" data-chg="drv" data-f="name" data-id="${d.id}" aria-label="Navn" /></td>
        <td><select data-chg="drv" data-f="div" data-id="${d.id}" aria-label="Divisjon"><option value="1" ${d.div !== 2 ? "selected" : ""}>Div 1</option><option value="2" ${d.div === 2 ? "selected" : ""}>Div 2</option></select></td>
        ${dcOn ? `<td><input class="in dcid" value="${esc(S.dIds.get(CORE.norm(d.name)) || "")}" data-chg="dcId" data-key="${esc(CORE.norm(d.name))}" inputmode="numeric" maxlength="20" placeholder="Valgfri" aria-label="Discord-ID" /></td>` : ""}
        ${irTd(d)}<td class="num">${counts[CORE.norm(d.name)] || 0}</td>
        <td class="act">${conf ? `<button class="btn sm danger" data-act="delDrv" data-id="${d.id}">Slett</button><button class="btn sm ghost" data-act="cancelConfirm">Avbryt</button>` : `<button class="btn sm ghost" data-act="askDelDrv" data-id="${d.id}" aria-label="Slett ${esc(d.name)}">Slett</button>`}</td></tr>`
        : `<tr><td class="num">${esc(d.num || "")}</td><td class="name">${esc(d.name)}</td><td><span class="div d${d.div || 1}">${d.div || 1}</span></td>${irTd(d)}<td class="num">${counts[CORE.norm(d.name)] || 0}</td><td></td></tr>`;
    }).join("");
    return `<div class="viewhead"><div><h2>Førere</h2><p class="muted">${S.drivers.length} førere · ${n2} i ${esc(d2n)}. Nye førere legges til automatisk ved import.</p></div>
      <div class="tools">${drvSeg()}<input type="search" id="q" placeholder="Søk etter fører" value="${esc(S.q)}" data-inp="q" aria-label="Søk" /></div></div>
      ${S.canWrite ? `<form class="addrow" data-form="addDrv"><input id="adNum" placeholder="#" class="num" aria-label="Bilnummer" /><input id="adName" placeholder="Navn, slik det står i iRacing" required aria-label="Navn" />
        <select id="adDiv" aria-label="Divisjon"><option value="1">Div 1</option><option value="2">Div 2</option></select><button class="btn" type="submit">Legg til fører</button></form>` : ""}
      ${S.canWrite && S.drivers.length ? `<div class="delall">${S.confirm === "delAllDrv"
        ? `<span>Slette alle ${S.drivers.length} førerne i denne ligaen? Resultatene beholdes.</span><button class="btn sm danger" data-act="delAllDrv">Slett alle</button><button class="btn sm ghost" data-act="cancelConfirm">Avbryt</button>`
        : `<button class="btn sm ghost" data-act="askDelAllDrv">Slett alle førere</button>`}</div>` : ""}
      ${dcOn && S.drivers.length ? `<p class="muted small">Førere med Discord-ID blir tagget når de får en protest mot seg. ID-en gjelder i alle ligaer, og bare arrangører ser den. Under «Førerdatabase» ser du alle førerne samlet.</p>` : ""}
      ${S.drivers.length ? `<div class="tablewrap"><table class="grid drv"><thead><tr><th class="num">#</th><th>Navn</th><th>Divisjon</th>${dcOn ? "<th>Discord-ID</th>" : ""}${irOn ? `<th class="num">iRating</th>` : ""}<th class="num">Løp</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
        : `<div class="empty"><h3>Ingen førere ennå</h3><p class="muted">Importer et løp, så legges førerne inn her automatisk.</p></div>`}`;
  }

  /* ---------------- Hall of Fame (på tvers av ligaene) ---------------- */
  /** Henter avsluttede sesonger, og resultatene fra ligaene som pågår. S.hall = { series, live, names }. */
  function needHall() {
    if (!S.hallCfg || S.hallLoading || (S.hall && !S.hall.stale)) return;
    S.hallLoading = true;
    if (S.hall) S.hall.stale = false;
    (async () => {
      const series = await DATA.hallSeries(), closed = new Set(series.map((s) => s.league_id).filter(Boolean));
      const open = S.leagues.filter((l) => !l.hidden && l.hall !== false && !closed.has(l.id));
      const live = await Promise.all(open.map(async (l) => {
        const [r, d, p] = await Promise.all([DATA.loadResults(l.id), DATA.loadDrivers(l.id), DATA.loadProtests(l.id)]);
        return HALL.liveSeries(l, r, d, p);
      }));
      const key = (s) => s.end_m + "|" + s.start_m + "|" + String(s.sort || 0).padStart(5, "0");
      series.sort((a, b) => (key(a) < key(b) ? 1 : -1));
      S.hall = { series, live, stale: !!(S.hall && S.hall.stale) };
    })().catch((e) => { S.hall = { err: (e && e.message) || "ukjent feil" }; }).then(() => { S.hallLoading = false; softRender(); });
  }
  const hallAll = () => S.hall.live.concat(S.hall.series);
  const hallName = (n) => HALL.resolver(S.hallCfg.aliases)(n);
  /** Land per fører: lagret flagg, ellers flagget i resultatene fra ligaene som pågår. */
  function hallFlags() {
    const m = new Map(Object.entries(S.hallCfg.flags || {}));
    (S.hall.live || []).forEach((s) => Object.entries(s.clubs).forEach(([k, c]) => { const n = CORE.norm(hallName(k)), code = HALL.codeOf(c); if (code && !m.get(n)) m.set(n, code); }));
    return m;
  }
  const mdl = (i) => `<i class="md m${i}" role="img" aria-label="${i}. plass"></i>`;
  const monthTxt = (m) => (m ? new Date(m + "-15T12:00:00").toLocaleDateString(I18N.locale, { month: "short", year: "numeric" }).replace(".", "") : "");
  const periodTxt = (s) => [monthTxt(s.start_m), monthTxt(s.end_m)].filter((x, i, a) => x && a.indexOf(x) === i).join(" – ");
  const HMODES = [["podium", "Hall of Fame"], ["races", "Race podiums"], ["series", "Sesonger"]];

  function viewHall() {
    if (S.hed && S.canWrite) return viewHallEdit();
    needHall();
    const mode = S.hallMode || "podium", H = S.hall;
    const seg = `<div class="seg" role="group" aria-label="Visning">${HMODES.map(([k, t]) => `<button class="${mode === k ? "on" : ""}" data-act="hallMode" data-v="${k}" aria-pressed="${mode === k}">${t}</button>`).join("")}</div>`;
    const head = (sub, tools) => `${S.canWrite && !S.hallCfg.public ? `<div class="status prov"><b>Ikke offentlig</b><span>Bare arrangører ser denne siden. Vis den for alle under Admin.</span></div>` : ""}
      <div class="viewhead stick"><div><h2>${HMODES.find((x) => x[0] === mode)[1]}</h2><p class="muted">${sub}</p></div><div class="tools">${seg}${tools || ""}</div></div>`;
    if (!H) return head("") + `<div class="empty"><div class="spin"></div><p>Henter…</p></div>`;
    if (H.err) return head("") + `<div class="empty"><p class="muted">Kunne ikke hente Hall of Fame. Last siden på nytt.</p></div>`;
    const topSel = mode === "series" ? "" : `<select class="exptop" data-chg="hallTop" aria-label="Førere i filen" title="Førere i filen" ${S.busy ? "disabled" : ""}><option value="10" ${hallTop() ? "selected" : ""}>Topp 10</option><option value="all" ${hallTop() ? "" : "selected"}>Alle førere</option></select>`;
    const exp = S.canWrite ? `<div class="exp">${topSel}${[["pdf", "PDF"], ["png", "PNG"], ["xlsx", "Excel"]].map(([f, t]) => `<button class="btn sm" data-act="export" data-kind="hall-${mode}" data-fmt="${f}" ${S.busy ? "disabled" : ""}>${t}</button>`).join("")}</div>` : "";
    if (mode === "series") return head(`${H.series.length} avsluttede sesonger. Trykk på en sesong for å se pallen i hvert løp.`, (S.canWrite ? `<button class="btn sm primary" data-act="hedNew">+ Legg til tidligere sesong</button>` : "") + exp) + hallAsk(hallAll()) + hallSeasons();
    const all = hallAll(), rows = HALL.count(all, hallName, mode), flags = hallFlags(), q = CORE.norm(S.q);
    const years = all.map((s) => (s.start_m || "").slice(0, 4)).filter(Boolean).sort();
    const nRaces = all.reduce((n, s) => n + s.races.filter((r) => r.p.some((x) => x && x !== "-")).length, 0);
    const sub = mode === "podium" ? `Sammenlagtpall i ${H.series.length} sesonger siden ${years[0] || ""}. Trykk på en fører for detaljer.` : `Pallplasser i ${nRaces} løp siden ${years[0] || ""}. Trykk på en fører for detaljer.`;
    const body = rows.filter((r) => !q || r.key.includes(q)).map((r) => {
      const open = S.hallOpen === mode + ":" + r.key;
      return `<tr class="hfr ${open ? "open" : ""}"><td class="pos ${r.pos <= 3 ? "p" + r.pos : ""}">${r.pos}</td>
        <td class="name"><button class="hfn" data-act="hallOpen" data-v="${esc(mode + ":" + r.key)}" aria-expanded="${open}">${HALL.flagSvg(flags.get(r.key)) || `<span class="fl"></span>`}<span data-notr>${esc(r.name)}</span></button></td>
        ${r.v.map((x) => `<td class="num ${x ? "" : "zero"}">${x}</td>`).join("")}<td class="num tot">${r.tot}</td></tr>${open ? hallDetail(all, mode, r, flags) : ""}`;
    }).join("");
    return head(sub, `<input type="search" id="q" placeholder="Søk etter fører" value="${esc(S.q)}" data-inp="q" aria-label="Søk" />` + exp) + hallAsk(all)
      + (body ? `<div class="tablewrap hfw"><table class="grid hf"><thead><tr><th class="pos">Pos</th><th>Fører</th><th class="num">${mdl(1)}</th><th class="num">${mdl(2)}</th><th class="num">${mdl(3)}</th><th class="num">Totalt</th></tr></thead><tbody>${body}</tbody></table></div>` : `<div class="empty"><p class="muted">Ingen treff.</p></div>`)
      + hallMerged();
  }
  function hallDetail(all, mode, r, flags) {
    const list = HALL.details(all, hallName, mode, r.key);
    const items = list.map((d) => `<div>${mode === "podium" ? mdl(d.place) : ""}<span data-notr><b>${esc(d.s.name)}</b> <em>${esc([d.s.car, monthTxt(d.s.end_m)].filter(Boolean).join(" · "))}</em></span>${mode === "races" ? `<span class="hfv">${d.v.map((x, i) => (x ? `<span>${mdl(i + 1)}${x}</span>` : "")).join("")}</span>` : ""}</div>`).join("");
    const nat = S.canWrite ? `<label class="hfnat"><span>Land</span> <select data-chg="hallFlag" data-key="${esc(r.key)}"><option value="">Ikke valgt</option>${Object.entries(HALL.NATIONS).map(([c, n]) => `<option value="${c}" ${flags.get(r.key) === c ? "selected" : ""}>${n}</option>`).join("")}</select></label>` : "";
    return `<tr class="hfx"><td colspan="6"><div class="hfg">${items}</div>${nat}</td></tr>`;
  }
  function hallSeasons() {
    const H = S.hall, w = S.canWrite, cols = w ? 8 : 7;
    const races = (s) => `<tr class="hfx"><td colspan="${cols}">${s.races.length ? `<div class="tablewrap short"><table class="grid"><thead><tr><th>Løp</th><th>Bane</th><th>${mdl(1)}</th><th>${mdl(2)}</th><th>${mdl(3)}</th></tr></thead><tbody data-notr>${s.races.map((r) => `<tr><td class="name">${esc(r.l)}</td><td class="muted">${esc(r.t || "")}</td>${[0, 1, 2].map((i) => `<td>${esc(r.p[i] ? hallName(r.p[i]) : "–")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<p class="muted small">Ingen løp er registrert.</p>`}</td></tr>`;
    const row = (s, id, podium, act) => { const open = S.hallOpen === "s:" + id;
      return `<tr class="hfr ${open ? "open" : ""}"><td class="name"><button class="hfn" data-act="hallOpen" data-v="s:${esc(id)}" aria-expanded="${open}"><span data-notr>${esc(s.name)}</span></button></td><td data-notr>${esc(s.car || "")}</td><td data-notr>${esc(periodTxt(s))}</td>${podium}<td class="num">${s.races.length}</td>${w ? `<td class="act">${act}</td>` : ""}</tr>${open ? races(s) : ""}`; };
    return `<div class="tablewrap"><table class="grid hfs"><thead><tr><th>Sesong</th><th>Bil</th><th>Periode</th><th>${mdl(1)}</th><th>${mdl(2)}</th><th>${mdl(3)}</th><th class="num">Løp</th>${w ? "<th></th>" : ""}</tr></thead><tbody>`
      + H.live.map((s) => row(s, s.leagueId, `<td colspan="3"><span class="tag hfl">Pågår</span> <span class="muted small">${s.done} av ${s.total} løp er kjørt</span></td>`, `<button class="btn sm ghost" data-act="hedClose" data-id="${s.leagueId}" ${s.done ? "" : "disabled"}>Avslutt sesong</button>`)).join("")
      + H.series.map((s) => row(s, s.id, [0, 1, 2].map((i) => `<td data-notr>${esc(s.podium[i] ? hallName(s.podium[i]) : "–")}</td>`).join(""), `<button class="btn sm ghost" data-act="hedEdit" data-id="${s.id}">Rediger</button>`)).join("")
      + `</tbody></table></div>`;
  }
  /** Spørsmål til arrangører om to navn er samme fører. */
  function hallAsk(series, max) {
    if (!S.canWrite) return "";
    const list = HALL.suggest(series, S.hallCfg.aliases); if (!list.length) return "";
    return `<section class="panel hfask"><h3>Samme fører?</h3><p class="muted small">Navnene ligner. Svarer du ja, telles pallplassene sammen.</p>${list.slice(0, max || 6).map((x) => `<div class="hfq"><span data-notr><b>${esc(x.from)}</b> = <b>${esc(x.to)}</b></span><span class="acts"><button class="btn sm primary" data-act="hallSame" data-from="${esc(x.from)}" data-to="${esc(x.to)}">Ja, samme</button><button class="btn sm ghost" data-act="hallSame" data-from="${esc(x.from)}" data-to="${esc(x.from)}">Nei, to førere</button></span></div>`).join("")}</section>`;
  }
  const hallList = () => `<datalist id="hallNames">${[...new Set([...HALL.namesOf(hallAll()).values()].map((x) => hallName(x.name)))].sort((a, b) => a.localeCompare(b, "nb")).map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>`;
  /** Navn som er slått sammen, og skjema for å slå sammen to til. Bare arrangører. */
  function hallMerged() {
    if (!S.canWrite) return "";
    const names = HALL.namesOf(hallAll());
    const list = Object.entries(S.hallCfg.aliases || {}).filter(([k, v]) => CORE.norm(v) !== k);
    return `<section class="panel hfask"><h3>Navn som telles sammen</h3><p class="muted small">Bruk dette når en fører har byttet navn eller er skrevet ulikt.</p>
      ${list.map(([k, v]) => `<div class="hfq"><span data-notr>${esc((names.get(k) || { name: k }).name)} → <b>${esc(v)}</b></span><button class="btn sm ghost" data-act="hallSplit" data-key="${esc(k)}">Del opp</button></div>`).join("")}
      <form data-form="hallMerge" class="addrow">${hallList()}<input id="hmFrom" list="hallNames" placeholder="Navnet som skal bort" required aria-label="Navnet som skal bort" /><input id="hmTo" list="hallNames" placeholder="Navnet som skal stå" required aria-label="Navnet som skal stå" /><button class="btn" type="submit">Slå sammen</button></form></section>`;
  }
  async function saveHallCfg(patch, msg) {
    const ok = await write(() => DATA.setHallConfig(patch), msg);
    if (ok) Object.assign(S.hallCfg, patch);
    render(); return ok;
  }
  async function setAlias(from, to, msg) {
    const al = { ...(S.hallCfg.aliases || {}) }, f = CORE.norm(from), t = HALL.resolver(al)(to);
    al[f] = t;
    if (CORE.norm(t) !== f && al[CORE.norm(t)] && CORE.norm(al[CORE.norm(t)]) === f) delete al[CORE.norm(t)];
    // Flagget følger med når bare det gamle navnet har et
    const fl = S.hallCfg.flags || {}, patch = { aliases: al };
    if (CORE.norm(t) !== f && fl[f] && !fl[CORE.norm(t)]) patch.flags = { ...fl, [CORE.norm(t)]: fl[f] };
    const ok = await saveHallCfg(patch, msg);
    if (ok && S.hed) { const D = S.hed; D.races.forEach((r) => (r.p = r.p.map((n) => (n ? hallName(n) : n)))); if (D.races.some((r) => r.rows) && !D.manual) hedFinal(); D.podium = D.podium.map((n) => (n ? hallName(n) : n)); render(); }
    return ok;
  }

  /* Skjemaet for en sesong: ny fra filer, avslutning av en liga, eller redigering */
  function openHed(x) { S.hed = { id: null, leagueId: null, name: "", car: "", start_m: "", end_m: "", podium: ["", "", ""], races: [], cls: "", files: [], errs: [], manual: false, ...x }; S.confirm = null; render(); window.scrollTo(0, 0); }
  function hedFinal() { const D = S.hed; D.final = HALL.finalFrom(D.races, D.cls, hallName); D.podium = [0, 1, 2].map((i) => (D.final[i] ? D.final[i].name : "")); }
  async function hedFiles(files) {
    const D = S.hed; if (!D || !files.length) return;
    D.errs = []; D.busy = true; render();
    for (const f of files) {
      try { D.files.push({ file: f.name, parsed: CORE.parseFile(f.name, await f.text()) }); }
      catch (e) { D.errs.push(f.name + ": " + ((e && e.message) || "Filen kunne ikke leses.")); }
    }
    if (S.hed !== D) return;
    const kept = D.races.filter((r) => !r.id), old = new Map(D.races.filter((r) => r.id).map((r) => [r.id, r]));
    const fresh = HALL.labelRaces(HALL.racesFromFiles(D.files)).filter((r) => !(D.gone || []).includes(r.id));
    fresh.forEach((r) => { const o = old.get(r.id); r.p = o ? o.p : HALL.top3(r.rows, D.cls, hallName); });
    D.races = kept.concat(fresh);
    if (!D.manual) hedFinal();
    const ms = fresh.map((r) => HALL.month(r.date)).filter(Boolean).sort();
    if (ms.length) { if (!D.start_m || ms[0] < D.start_m) D.start_m = ms[0]; if (!D.end_m || ms[ms.length - 1] > D.end_m) D.end_m = ms[ms.length - 1]; }
    D.busy = false; render();
  }
  function viewHallEdit() {
    const D = S.hed, cls = HALL.classesOf(D.races), conf = S.confirm === "hedDel";
    const inp = (path, v, ph, list) => `<input value="${esc(v || "")}" data-chg="hed" data-f="${path}" placeholder="${ph || ""}" ${list ? `list="hallNames"` : ""} aria-label="${ph || ""}" />`;
    const month = (f, t) => `<label class="fld"><span>${t}</span><input type="month" value="${esc(D[f])}" data-chg="hed" data-f="${f}" placeholder="2026-06" /></label>`;
    const live = D.leagueId && !D.id;
    const warn = live ? [D.done < D.total ? `<p class="warnt small">Bare ${D.done} av ${D.total} løp har resultat.</p>` : "", D.open ? `<p class="warnt small">${D.open} protester er ikke avgjort. Avgjør dem først, så straffene kommer med.</p>` : ""].join("") : "";
    const sub = live ? "Kontroller pallen før du lagrer. Etterpå er sesongen låst, også om ligaen slettes." : D.id ? "Rett det som er feil, og lagre." : "Last opp resultatfilene, kontroller pallen og lagre.";
    const races = D.races.map((r, i) => `<tr><td><input value="${esc(r.l)}" data-chg="hed" data-f="races.${i}.l" aria-label="Løp" /></td><td><input value="${esc(r.t || "")}" data-chg="hed" data-f="races.${i}.t" aria-label="Bane" /></td>${[0, 1, 2].map((j) => `<td><input value="${esc(r.p[j] || "")}" list="hallNames" data-chg="hed" data-f="races.${i}.p.${j}" aria-label="${j + 1}. plass" /></td>`).join("")}<td class="act"><button class="btn sm ghost" data-act="hedRmRace" data-i="${i}">Fjern</button></td></tr>`).join("");
    const fin = (D.final || []).slice(0, 6).map((x, i) => `${i + 1}. ${x.name} (${fmtPts(x.total)})`).join(" · ");
    return `${hallList()}<div class="viewhead"><div><h2>${live ? "Avslutt sesong" : D.id ? "Rediger sesong" : "Legg til tidligere sesong"}</h2><p class="muted">${sub}</p>${warn}</div>
      <div class="tools"><button class="btn ghost" data-act="hedCancel">Avbryt</button><button class="btn primary" data-act="hedSave" ${D.busy ? "disabled" : ""}>Lagre sesongen</button></div></div>
      <section class="panel"><div class="grid2"><label class="fld"><span>Navn</span>${inp("name", D.name, "S3 2026 CSL GT3")}</label><label class="fld"><span>Bil</span>${inp("car", D.car, "GT3")}</label>${month("start_m", "Start")}${month("end_m", "Slutt")}</div></section>
      ${live ? "" : `<section class="panel"><h3>Resultatfiler</h3><label class="drop" id="drop"><b>Slipp alle resultatfilene her</b><span class="muted small">JSON eller CSV, flere om gangen. Eller trykk for å velge.</span><input type="file" multiple accept=".json,.csv,application/json,text/csv" data-chg="hedFiles" /></label>
        ${D.busy ? `<p class="muted small">Leser filene…</p>` : ""}${D.errs.map((e) => `<p class="error small">${esc(e)}</p>`).join("")}
        ${D.files.length ? `<p class="muted small">${D.files.length} filer er lest.</p>` : ""}
        ${cls.length ? `<label class="fld"><span>Bilklasse</span><select data-chg="hedCls"><option value="">Alle klasser samlet</option>${cls.map((c) => `<option data-notr value="${c.id}" ${String(D.cls) === String(c.id) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label><p class="muted small">Filene har flere bilklasser. Lag én sesong per klasse hvis de hadde hver sin tabell.</p>` : ""}</section>`}
      ${hallAsk(S.hall ? hallAll().concat([{ podium: D.podium, races: D.races }]) : [], 12)}
      <section class="panel"><h3>Sammenlagt</h3>${fin ? `<p class="muted small"><span>Forslag med standard CSL-poeng, uten straffer og strykninger:</span> <span data-notr>${esc(fin)}</span></p>` : ""}
        <div class="hfp">${[0, 1, 2].map((i) => `<label class="fld"><span>${mdl(i + 1)} ${i + 1}. plass</span><input value="${esc(D.podium[i] || "")}" list="hallNames" data-chg="hed" data-f="podium.${i}" /></label>`).join("")}</div></section>
      <section class="panel"><h3>Pallen i hvert løp</h3>${races ? `<div class="tablewrap"><table class="grid hfe"><thead><tr><th>Løp</th><th>Bane</th><th>${mdl(1)}</th><th>${mdl(2)}</th><th>${mdl(3)}</th><th></th></tr></thead><tbody>${races}</tbody></table></div>` : `<p class="muted small">Ingen løp er registrert.</p>`}
        <div class="row"><button class="btn sm" data-act="hedAddRace">+ Legg til løp</button></div></section>
      <div class="row"><button class="btn primary" data-act="hedSave" ${D.busy ? "disabled" : ""}>Lagre sesongen</button><button class="btn ghost" data-act="hedCancel">Avbryt</button>
        ${D.id ? (conf ? `<span class="confirm"><span>${D.leagueId ? "Låse opp? Sesongen teller igjen fra ligaen, og sammenlagtpallen fjernes til du avslutter på nytt." : "Slette sesongen og pallplassene i den?"}</span> <button class="btn sm danger" data-act="hedDel">${D.leagueId ? "Lås opp" : "Slett"}</button><button class="btn sm ghost" data-act="cancelConfirm">Avbryt</button></span>` : `<button class="btn ghost" data-act="hedAskDel">${D.leagueId ? "Lås opp sesongen" : "Slett sesongen"}</button>`) : ""}</div>`;
  }
  async function saveHed() {
    const D = S.hed; if (!D) return;
    const t = (v) => String(v || "").trim(), p3 = (p) => [0, 1, 2].map((i) => t(p[i]));
    if (!t(D.name)) return toast("Skriv navnet på sesongen.", "err");
    if (!t(D.podium[0])) return toast("Fyll inn vinneren sammenlagt.", "err");
    const bad = [["podium", D.podium], ...D.races.map((r) => [r.l, r.p])].find(([, p]) => { const k = p3(p).filter(Boolean).map((n) => CORE.norm(hallName(n))); return new Set(k).size < k.length; });
    if (bad) return toast(bad[0] === "podium" ? "Samme fører står to ganger på sammenlagtpallen." : "Samme fører står to ganger på pallen i " + bad[0] + ".", "err");
    for (const f of ["start_m", "end_m"]) if (D[f] && !/^\d{4}-\d{2}$/.test(D[f])) return toast("Skriv måneden som 2026-06.", "err");
    const row = { name: t(D.name), car: t(D.car), start_m: D.start_m || "", end_m: D.end_m || "", podium: p3(D.podium), races: D.races.map((r) => ({ l: t(r.l), t: t(r.t), p: p3(r.p) })).filter((r) => r.p.some(Boolean)) };
    if (D.leagueId) row.league_id = D.leagueId;
    if (!D.id) row.sort = Math.max(0, ...S.hall.series.map((s) => s.sort || 0)) + 1;
    D.busy = true; render();
    const ok = await write(() => DATA.saveHallSeries(D.id, row), "Sesongen er lagret.");
    D.busy = false;
    if (!ok) { render(); return; }
    // Ta vare på flaggene fra filene, for førere som ikke har et
    const flags = { ...(S.hallCfg.flags || {}) }, n0 = Object.keys(flags).length;
    const put = (name, c) => { const k = CORE.norm(hallName(name)), code = HALL.codeOf(c); if (code && !flags[k]) flags[k] = code; };
    D.races.forEach((r) => (r.rows || []).forEach((x) => put(x.name, x.club)));
    Object.entries(D.clubs || {}).forEach(([k, c]) => put(k, c));
    if (Object.keys(flags).length > n0) await DATA.setHallConfig({ flags }).then(() => { S.hallCfg.flags = flags; }).catch(() => {});
    S.hed = null; S.hall = null; S.hallMode = "series"; render(); window.scrollTo(0, 0);
  }
  /** Hvor mange plasser eksporten av Hall of Fame / Race podiums tar med: 10 (standard) eller 0 = alle. */
  const hallTop = () => (store.get("csl-halltop") === "all" ? 0 : 10);
  /** Tabellmodell for eksport. Overskriftene er på engelsk, som de andre eksportene. */
  function hallModel(mode) {
    if (mode === "series") return { file: "CSL_Seasons", title: "CSL Seasons", sheet: "Seasons",
      columns: [{ label: "Season", w: 250, align: "l", bold: true }, { label: "Car", w: 130, align: "l" }, { label: "Period", w: 150, align: "l" }, { label: "Winner", w: 190, align: "l", bold: true }, { label: "Runner up", w: 190, align: "l" }, { label: "Third place", w: 190, align: "l" }],
      rows: S.hall.series.map((s) => [s.name, s.car, [s.start_m, s.end_m].filter(Boolean).join(" – "), ...[0, 1, 2].map((i) => (s.podium[i] ? hallName(s.podium[i]) : ""))]) };
    const top = hallTop(), pod = mode === "podium", flags = hallFlags();
    // Deler flere 10.-plassen, blir alle med
    const rows = HALL.count(hallAll(), hallName, mode).filter((r) => !top || r.pos <= top);
    const uri = (c) => { const s = HALL.flagSvg(c); return s ? "data:image/svg+xml," + encodeURIComponent(s) : ""; };
    return { file: (pod ? "CSL_Hall_of_Fame" : "CSL_Race_Podiums") + (top ? "_Top" + top : ""), title: (pod ? "CSL Hall of Fame" : "CSL Race Podiums") + (top ? " – Top " + top : ""), sheet: pod ? "Hall of Fame" : "Race Podiums",
      columns: [{ label: "Pos", w: 50, align: "c", bold: true }, { label: "Driver", w: 230, align: "l", bold: true }, { label: "Nat", w: 50, align: "c" }, { label: "1st", w: 52, align: "c" }, { label: "2nd", w: 52, align: "c" }, { label: "3rd", w: 52, align: "c" }, { label: "Total", w: 60, align: "c", bold: true }],
      rows: rows.map((r) => [r.pos, r.name, (flags.get(r.key) || "").toUpperCase(), ...r.v, r.tot]),
      styles: rows.map((r) => [{ rank: r.pos <= 3 ? r.pos : null }, {}, { img: uri(flags.get(r.key)) }, {}, {}, {}, {}]) };
  }

  /* ---------------- oppsett ---------------- */
  function genPw() {
    const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", a = new Uint32Array(12); crypto.getRandomValues(a);
    S.pwSuggest = [...a].map((x) => abc[x % abc.length]).join("");
    const p = $("#apPw"); if (p) p.value = S.pwSuggest;
  }
  /** Etter «Legg til»: lag konto med et tilfeldig passord, og vis passordet så det kan gis til personen. */
  async function afterAdd(email, who, kind) {
    const cfg = window.CSL_CONFIG || {};
    genPw(); const pw = S.pwSuggest; S.pwSuggest = "";
    try {
      const res = await DATA.createAccount(email, pw, cfg.supabaseUrl, cfg.supabaseAnonKey);
      S.accounts = null;
      if (res === "created") { S.newAcc = { email: email.trim().toLowerCase(), pw, kind }; render(); toast(who + " er lagt til, og kontoen er opprettet."); }
      else { S.newAcc = null; render(); toast(who + " er lagt til. Personen har konto fra før og logger inn med sitt vanlige passord."); }
    } catch (e) {
      S.pwEmail = email; S.pwSuggest = pw; render();
      const panel = $("#pwPanel"); if (panel) panel.scrollIntoView({ behavior: "smooth", block: "center" });
      toast(who + " er lagt til, men kontoen kunne ikke opprettes: " + ((e && e.message) || "ukjent feil") + ". Trykk «Sett passordet» for å prøve igjen.", "err");
    }
  }
  function newAccBox(kind) {
    const N = S.newAcc; if (!N || N.kind !== kind) return "";
    return `<div class="newacc"><p>Kontoen til <b>${esc(N.email)}</b> er opprettet. Passord: <code>${esc(N.pw)}</code></p>
      <p class="small muted">Gi e-post og passord til personen, f.eks. på Discord. Passordet vises bare nå. Personen kan bytte det etter innlogging ved å trykke på e-postadressen sin øverst.</p>
      <div class="row"><button class="btn sm" data-act="copyNewAcc">Kopier innlogging</button><button class="btn sm ghost" data-act="hideNewAcc">Ferdig</button></div></div>`;
  }
  /** Discord-varsler per liga. Lagres i egen tabell med en gang (ikke i oppsettet, som alle kan lese). */
  function discordPanel(L) {
    if (!S.dc || S.dc.lid !== L.id) {
      const dc = S.dc = { lid: L.id, hook: undefined, st: undefined };
      Promise.all([DATA.discordHook(L.id), DATA.discordHook(L.id, true)]).then(([a, b]) => { dc.hook = a; dc.st = b; }).catch(() => { dc.fail = true; }).then(() => softRender());
    }
    const dc = S.dc;
    const sql = (t) => `<p class="muted small"><span>${t}</span> <code>supabase/discord.sql</code> i Supabase (SQL Editor → New query → lim inn → Run), og last siden på nytt.</p>`;
    // k = "hook" (førernes kanal) eller "st" (stewardenes kanal)
    const one = (k) => dc[k] ? `<p><span class="badge nfa">Varsler er på</span></p>
        <div class="row"><button class="btn sm" data-act="dcTest" data-v="${k}" ${dc.busy ? "disabled" : ""}>${dc.busy === k ? "Sender…" : "Send testmelding"}</button>${S.confirm === "dcOff:" + k ? `<span class="confirm">Slå av varsler? <button class="btn sm danger" data-act="dcOff" data-v="${k}">Slå av</button><button class="btn sm ghost" data-act="cancelConfirm">Avbryt</button></span>` : `<button class="btn sm ghost" data-act="askDcOff" data-v="${k}">Slå av varsler</button>`}</div>`
      : `<label class="fld"><span>Webhook-adresse</span><input id="dcUrl-${k}" type="url" autocomplete="off" spellcheck="false" maxlength="300" placeholder="https://discord.com/api/webhooks/…" /></label>
        <div class="row"><button class="btn sm primary" data-act="dcSave" data-v="${k}">Slå på varsler</button></div>`;
    const body = dc.fail ? `<p class="error">Kunne ikke hente Discord-oppsettet. Last siden på nytt.</p>`
      : dc.hook === undefined ? `<p class="muted small">Henter…</p>`
      : dc.hook === null ? sql("Discord-varsler er ikke satt opp i databasen ennå. Kjør")
      : `<h4 class="dch">Kanal for førerne</h4><p class="muted small">Tagger motparten og ber om svar innen svarfristen. Legg inn Discord-ID under Førere for å tagge førerne.</p>${one("hook")}
        <h4 class="dch">Kanal for stewards</h4><p class="muted small">Får de samme varslene, uten tagging. Samme webhook kan brukes i alle ligaene.</p>${dc.st === null ? sql("Kanalen for stewards er ikke satt opp i databasen ennå. Kjør") : one("st")}
        ${dc.hook && dc.st ? "" : `<p class="muted small">I Discord: Rediger kanal → Integrasjoner → Webhooks → Ny webhook → Kopier URL. Den som har adressen, kan poste i kanalen, så ikke del den. Bare arrangører kan lese den her.</p>`}`;
    return `<section class="panel"><h3>Discord-varsler</h3><p class="muted small">Poster i Discord når en protest eller anke sendes inn. Lagres med en gang. Skjulte ligaer varsler ikke.</p>${body}</section>`;
  }
  function viewSetup(L) {
    if (!S.draft || S.draftFor !== L.id) { S.draft = JSON.parse(JSON.stringify({ hall: L.hall !== false, name: L.name, races: L.races, rounds: L.rounds, scale: L.scale, d2: L.d2 || { enabled: false, name: "Division 2", ownPoints: true }, bestOf: L.bestOf || 0, carBonus: { enabled: false, pts: 2, min: 0, per: "season", ...(L.carBonus || {}) }, stStyle: L.stStyle || "", slug: L.slug || "", theme: L.theme || "csl", hidden: !!L.hidden, test: !!L.test, logo: L.logo || "", protests: CORE.protestDefaults(L.protests), raceday: L.raceday || [] })); S.draftFor = L.id; }
    const D = S.draft;
    const conf = S.confirm === "delLeague";
    const P = D.protests;
    const hours = (field, none) => `<select data-dr="protests.${field}" data-num="1">${none ? `<option value="0" ${!+P[field] ? "selected" : ""}>Ingen frist</option>` : ""}${[12, 24, 48, 72, 96, 168].map((h) => `<option value="${h}" ${+P[field] === h ? "selected" : ""}>${h === 168 ? "1 uke" : h + " timer"}</option>`).join("")}</select>`;
    const protestPanels = !Array.isArray(S.protests)
      ? `<section class="panel"><h3>Protester</h3><p class="muted small">Protestsystemet er ikke satt opp i databasen ennå. Kjør <code>supabase/protester.sql</code> i Supabase (SQL Editor → New query → lim inn → Run), og last siden på nytt.</p></section>`
      : `<section class="panel"><h3>Protester</h3>
        <label class="chk"><input type="checkbox" ${P.enabled ? "checked" : ""} data-dr="protests.enabled" /> Ta imot protester i denne ligaen</label>
        <div class="grid2">
          <label class="fld"><span>Protestfrist etter løpsslutt</span>${hours("deadlineH")}</label>
          <label class="fld"><span>Svarfrist etter innsendt protest</span>${hours("responseH", true)}</label>
          <label class="fld"><span>Ankefrist etter avgjørelse</span>${hours("appealH")}</label>
          <label class="fld"><span>Protester per fører per runde</span><input type="number" min="1" max="20" class="num" value="${+P.perRound || 2}" data-dr="protests.perRound" /></label>
          <label class="fld"><span>Video</span><select data-dr="protests.video"><option value="req" ${P.video === "req" ? "selected" : ""}>Påkrevd</option><option value="opt" ${P.video !== "req" ? "selected" : ""}>Valgfri</option></select></label>
        </div>
        <label class="chk"><input type="checkbox" ${P.upload !== false ? "checked" : ""} data-dr="protests.upload" /> Førere kan laste opp video som fil (maks 50 MB)</label>
        <p class="muted small">Fristen regnes fra løpsslutt: session start + hele Raceday-programmet (uten program: løpsstart). Uten klokkeslett regnes den fra midnatt etter datoen. Runder uten dato har ingen frist.</p>
        <p class="muted small">Svarfristen er tiden den det protesteres mot har til å svare og legge ved bevis. Svar tas imot til saken er avgjort, også etter fristen. Stewards får en advarsel hvis de avgjør saken før fristen er ute og noen ikke har svart. Ved anke regnes fristen fra anken.</p>
        <label class="fld"><span>Hendelsestyper (én per linje)</span><textarea rows="7" data-dr="protests.kindsText">${esc(P.kinds.join("\n"))}</textarea></label></section>
      <section class="panel"><h3>Regler</h3><p class="muted small">Reglene stewards velger mellom når de avgjør en sak. Én regel per linje, med nummer og navn fra regelheftet, for eksempel «3.4 Overtaking». «${CORE.RULE_OTHER}» kommer alltid nederst i listen, og da skriver stewarden selv hvilken regel det gjelder.</p>
        <label class="fld"><span>Regler (én per linje)</span><textarea rows="15" data-dr="protests.rulesText">${esc((P.rules || []).join("\n"))}</textarea></label>
        <p class="muted small">Sist i listen: <b>${esc(CORE.RULE_OTHER)}</b></p></section>
      ${discordPanel(L)}`;
    return `<div class="viewhead"><div><h2>Oppsett liga</h2><p class="muted">Gjelder «${esc(L.name)}». Endringer lagres når du trykker «Lagre oppsett». Arrangører, stewards og passord finner du under Admin.</p></div>
      <div class="tools"><button class="btn primary" data-act="saveSetup">Lagre oppsett</button></div></div>
      <div class="setup">
      <h3 class="setgrp">Serien</h3>
      <section class="panel"><h3>Serien</h3>
        <label class="chk"><input type="checkbox" ${D.hidden ? "" : "checked"} data-dr="active" /> Aktiv: synlig for alle</label>
        <p class="muted small">${D.hidden ? "<b>Ligaen er skjult.</b> Bare innloggede arrangører ser den" + (D.test ? ", og stewards fordi den er testmiljø" : "") + ". Andre ser den ikke i menyen, og lenker til den virker ikke." : "Ta bort haken for å skjule ligaen for alle andre enn arrangører, f.eks. mens den settes opp eller etter sesongen. Historikken beholdes."}</p>
        ${D.hidden ? `<label class="chk"><input type="checkbox" ${D.test ? "checked" : ""} data-dr="test" /> Testmiljø for stewards</label>
        <p class="muted small">Stewards ser ligaen og kan prøve protestsystemet i den. Ta bort haken for skjulte ligaer som bare skal ligge som historikk.</p>` : ""}
        ${S.hallCfg ? `<label class="chk"><input type="checkbox" ${D.hall ? "checked" : ""} data-dr="hall" /> Teller i Hall of Fame og Race podiums</label>
        <p class="muted small">Ta bort haken for testligaer. Skjulte ligaer teller aldri.</p>` : ""}
        <label class="fld"><span>Farger på eksport (PDF, PNG, Excel)</span><select data-dr="theme">${Object.entries(EXPORT.THEMES).map(([k, t]) => `<option value="${k}" ${(D.theme || "csl") === k ? "selected" : ""}>${esc(t.label)}</option>`).join("")}</select></label>
        ${(() => { const t = EXPORT.THEMES[D.theme] || EXPORT.THEMES.csl; return `<div class="thprev"><div style="background:${t.title};color:${t.titleInk}">${esc(D.name || "Serie")}</div><div style="background:${t.head};color:${t.headInk}">Pos · Driver · Points</div><div style="background:${t.rowA}">1 · …</div><div style="background:${t.rowB}">2 · …</div></div>`; })()}
        <label class="fld"><span>Navn (brukes i overskriftene på PDF og bilder)</span><input value="${esc(D.name)}" data-dr="name" maxlength="80" /></label>
        <div class="logo"><img src="${esc(D.logo || CSL_LOGO)}" alt="Logo" /><div class="stack">
          <label class="btn sm" for="logoFile">Bytt logo</label><input type="file" id="logoFile" accept="image/*" hidden data-chg="logo" />
          ${D.logo ? `<button class="linkbtn" data-act="logoReset">Bruk CSL-logoen</button>` : `<span class="muted small">CSL-logoen brukes</span>`}</div></div>
      </section>
      <section class="panel"><h3>Løp per runde</h3><p class="muted small">Kort navn vises i kolonnene i standings.</p>
        ${D.races.map((r, i) => `<div class="racerow"><input value="${esc(r.label)}" data-dr="races.${i}.label" aria-label="Navn" placeholder="Feature" /><input value="${esc(r.short || "")}" data-dr="races.${i}.short" aria-label="Kort navn" placeholder="Feat" class="short" />
          ${D.races.length > 1 ? `<button class="btn sm ghost" data-act="rmRace" data-i="${i}" aria-label="Fjern">Fjern</button>` : ""}</div>`).join("")}
        <button class="btn sm" data-act="addRace">+ Legg til løp</button></section>
      <section class="panel wide"><h3>Runder</h3>
        <label class="fld inline"><span>Antall runder</span><input type="number" min="1" max="30" value="${D.rounds.length}" data-chg="nRounds" class="num" /></label>
        <div class="rounds"><div class="roundrow rhead muted small"><span class="rn"></span><span class="c1">Bane</span><span class="c2">Dato</span><span class="c3">Session start</span><span class="c3">Løpsstart</span></div>${D.rounds.map((rd, i) => `<div class="roundrow"><span class="rn">R${i + 1}</span><input value="${esc(rd.track || "")}" placeholder="Bane" data-dr="rounds.${i}.track" aria-label="Bane runde ${i + 1}" /><input type="date" value="${esc(rd.date || "")}" data-dr="rounds.${i}.date" aria-label="Dato runde ${i + 1}" /><input type="time" value="${esc(rd.start || "")}" data-dr="rounds.${i}.start" aria-label="Session start runde ${i + 1}" title="Session start" /><input type="time" value="${esc(rd.race || "")}" data-dr="rounds.${i}.race" aria-label="Løpsstart runde ${i + 1}" title="Løpsstart${racedayRaceStart(rd, racedayOf(D)) ? " (tom = " + racedayRaceStart(rd, racedayOf(D)) + " fra Raceday)" : ""}" /></div>`).join("")}</div>
        <p class="muted small">Kolonner: bane, dato, <b>session start</b> og <b>løpsstart</b>. Står løpsstart tom, hentes den fra Raceday-programmet (første Heat/Race/Feature) når du lagrer. Protestfristen regnes fra løpsslutt = session start + hele Raceday-programmet${D.rounds.some((r) => racedayEnd(r, racedayOf(D))) ? "" : " (legg inn Raceday-programmet, ellers brukes løpsstart)"}.</p></section>
      <section class="panel wide"><h3>Raceday</h3><p class="muted small">Programmet for en løpskveld. Klokkeslettene regnes ut fra session start på runden.</p>
        <div class="rdrows">${(D.raceday || []).map((x, i) => `<div class="rdrow"><input value="${esc(x.session || "")}" placeholder="Practice" data-dr="raceday.${i}.session" aria-label="Økt" /><input type="number" min="0" max="600" class="num" value="${+x.min || ""}" placeholder="min" data-dr="raceday.${i}.min" aria-label="Varighet i minutter" /><span class="muted small">min</span><input value="${esc(x.info || "")}" placeholder="Info, f.eks. Reverse top 8" data-dr="raceday.${i}.info" aria-label="Info" /><button class="btn sm ghost" data-act="rmRd" data-i="${i}" aria-label="Fjern">✕</button></div>`).join("")}</div>
        <button class="btn sm" data-act="addRd">+ Legg til økt</button>
        ${racedayOf(D).length ? `<div class="muted small" style="margin-top:8px">Forhåndsvisning (start ${esc((D.rounds.find((r) => r.start) || {}).start || "ikke satt")}):</div>${racedayTable(racedayOf(D), (D.rounds.find((r) => r.start) || {}).start)}` : ""}</section>
      <section class="panel"><h3>Lenker til ligaen</h3>
        <p class="muted small">Del disse lenkene, så åpnes riktig liga direkte uten nedtrekksmenyen. Adresselinjen viser også alltid lenken til det du ser på.</p>
        <label class="fld"><span>Lenkenavn (små bokstaver, tall og bindestrek)</span><input value="${esc(D.slug || "")}" data-dr="slug" maxlength="60" placeholder="${esc(slugify(D.name) || "lenkenavn")}" /></label>
        <ul class="links">${[["Schedule", "schedule"], ["Standings", "standings"], ["Resultater", "resultater"], ["Protester", "protester"]].map(([t, side]) => { const u = leagueUrl(L, side); return `<li><span class="lt">${t}</span><a href="${esc(u)}" class="mono small">${esc(u)}</a><button class="btn sm ghost" data-act="copyLink" data-url="${esc(u)}">Kopier</button></li>`; }).join("")}
          ${(() => { const u = leagueUrl(L, "protester") + "#protest"; return `<li><span class="lt">Protestskjema</span><a href="${esc(u)}" class="mono small">${esc(u)}</a><button class="btn sm ghost" data-act="copyLink" data-url="${esc(u)}">Kopier</button></li>`; })()}</ul>
        <p class="muted small">Endrer du lenkenavnet, slutter de gamle lenkene å virke når du trykker «Lagre oppsett». Står feltet tomt, lages lenkenavnet av navnet på serien.</p></section>
      <h3 class="setgrp">Poeng og visning</h3>
      <section class="panel"><h3>Poeng</h3>
        <label class="fld"><span>Poengskala fra 1. plass og nedover, skilt med komma</span><textarea rows="4" data-dr="scaleText">${esc(D.scale.join(", "))}</textarea></label>
        <label class="fld inline"><span>Tellende løp (0 = alle teller)</span><input type="number" min="0" value="${+D.bestOf || 0}" data-dr="bestOf" class="num" /></label>
        <label class="chk"><input type="checkbox" ${D.carBonus.enabled ? "checked" : ""} data-dr="carBonus.enabled" /> Bonuspoeng for fast bil</label>
        ${D.carBonus.enabled ? `<label class="fld inline"><span>Bonus gis</span><select data-dr="carBonus.per">${[["season", "Én gang, når sesongen er ferdig"], ["round", "Per runde"], ["race", "Per løp"]].map(([v, t]) => `<option value="${v}" ${(D.carBonus.per || "season") === v ? "selected" : ""}>${t}</option>`).join("")}</select></label><label class="fld inline"><span>Bonuspoeng${D.carBonus.per === "race" ? " per løp" : D.carBonus.per === "round" ? " per runde" : ""}</span><input type="number" min="0" step="1" value="${+D.carBonus.pts || 0}" data-dr="carBonus.pts" class="num" /></label><label class="fld inline"><span>Minste antall løp (0 = ingen grense)</span><input type="number" min="0" step="1" value="${+D.carBonus.min || 0}" data-dr="carBonus.min" class="num" /></label>` : ""}
        <p class="muted small">Bonusen gis én gang, når alle løp i sesongen er importert, til førere som har brukt samme bil i alle løp de kjørte. Bilen i førerens første løp er den faste bilen. Å stå over løp gjør ikke noe, men den som bytter bil, mister bonusen. Med minste antall løp må føreren også ha kjørt minst så mange løp. Den som ikke lenger kan nå det, mister bonusen. Standings viser etter hvert løp hvem som ligger an og hvem som har mistet den. Bonusen legges til totalen i standings og eksportene. Per runde eller per løp: bonusen gis for hver runde eller hvert løp man kjører, fra og med andre runde man kjører (heat i første runde gir ikke bonus), og halveres i løp med halve poeng. Bytter man bil, mister man all bonus.</p></section>
      <section class="panel"><h3>Divisjoner</h3>
        <label class="chk"><input type="checkbox" ${D.d2.enabled ? "checked" : ""} data-dr="d2.enabled" /> Egen tabell for Division 2</label>
        <label class="fld"><span>Navn på divisjonen</span><input value="${esc(D.d2.name || "Division 2")}" data-dr="d2.name" /></label>
        <label class="chk"><input type="checkbox" ${D.d2.ownPoints !== false ? "checked" : ""} data-dr="d2.ownPoints" /> Egen poengfordeling: beste Div 2-fører får ${+D.scale[0] || 60} poeng</label>
        <p class="muted small">Divisjon hentes fra «Car Class ID» i resultatfilen når den finnes (1 = Div 1, 2 = Div 2). Ellers brukes divisjonen i førerlisten.</p></section>
      <section class="panel"><h3>Visning</h3>
        <label class="fld inline"><span>Stil på standings</span><select data-dr="stStyle">${[["", "Standard"], ["A", "A: Linjer mellom runder"], ["B", "B: Annenhver runde med farge"], ["C", "C: Farge, uthevet total og faste navn"]].map(([v, t]) => `<option value="${v}" ${(D.stStyle || "") === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <p class="muted small">Gjelder bare tabellen på nettsiden, ikke eksportene. A: tydelig linje mellom hver runde og stiplet linje mellom løpene. B: hver andre runde får svak farge. C: som B, med uthevet total, og plass og navn står fast når man blar sidelengs.</p></section>
      <h3 class="setgrp">Protester</h3>
      ${protestPanels}
      <h3 class="setgrp">Faresone</h3>
      <section class="panel danger"><h3>Slett liga</h3><p class="muted small">Sletter oppsett, førere og alle resultater for «${esc(L.name)}» for alle i gruppa.</p>
        ${S.hallCfg && L.hall !== false && !L.hidden ? `<p class="muted small">Skal sesongen telle i Hall of Fame etterpå, må du avslutte den der først (Hall of Fame → Sesonger → «Avslutt sesong»).</p>` : ""}
        ${conf ? `<span class="confirm">Er du sikker? <button class="btn sm danger" data-act="delLeague">Slett ligaen</button><button class="btn sm ghost" data-act="cancelConfirm">Avbryt</button></span>` : `<button class="btn sm ghost" data-act="askDelLeague">Slett liga</button>`}</section>
      </div>`;
  }
  /** Sletter videoer som er eldre enn VID_DAYS dager og hører til ferdige saker (eller ingen sak). Filer kan ikke slettes med SQL,
      så det gjøres når en arrangør åpner siden innlogget. Videoer i åpne saker blir liggende til saken er ferdig og ikke kan ankes. */
  const VID_DAYS = 14;
  async function purgeVideos() {
    if (S.purged) return; S.purged = true;
    try {
      const old = ((await DATA.listVideos()) || []).filter((x) => x.done && Date.now() - new Date(x.created_at).getTime() > VID_DAYS * 864e5);
      if (!old.length) return;
      await DATA.deleteVideos(old.map((x) => x.name)); S.videos = undefined;
    } catch (e) { console.warn("Rydding av videoer:", e.message); }
  }
  /** Admin: plassen de opplastede videoene bruker, og sletting. S.videos: undefined = ikke hentet, null = video.sql er ikke kjørt. */
  function videoPanel() {
    if (S.videos === undefined && !S.videosLoading) { S.videosLoading = true; DATA.listVideos().then((v) => { S.videos = v; }).catch(() => { S.videos = false; }).finally(() => { S.videosLoading = false; softRender(); }); }
    const V = S.videos, head = `<section class="panel" id="vidPanel"><h3>Opplastede videoer</h3>`;
    if (V === undefined) return head + `<p class="muted small">Henter…</p></section>`;
    if (V === null) return head + `<p class="muted small">Opplasting av video er ikke satt opp i databasen ennå. Kjør <code>supabase/video.sql</code> i Supabase og last siden på nytt.</p></section>`;
    if (!V) return head + `<p class="muted small">Kunne ikke hente videoene. Last siden på nytt.</p></section>`;
    const sum = V.reduce((a, x) => a + +x.size, 0), done = V.filter((x) => x.done), cap = 900, pct = Math.min(100, (sum / 1048576 / cap) * 100);
    const ask = (v, txt, btn, cls) => (S.confirm === "delVid:" + v ? `<span class="confirm"><span>${txt}</span> <button class="btn sm danger" data-act="delVid" data-v="${esc(v)}">Slett</button><button class="btn sm ghost" data-act="cancelConfirm">Avbryt</button></span>`
      : `<button class="btn sm ${cls}" data-act="askDelVid" data-v="${esc(v)}" ${S.busy === "delVid" ? "disabled" : ""}>${btn}</button>`);
    return head + `<p class="muted small">Videoer førere har lastet opp i protester, i alle ligaer. Når plassen er brukt opp, kan førere bare legge ved lenker til dere har slettet noe.</p>
      <p class="muted small">Videoer eldre enn ${VID_DAYS} dager slettes automatisk når en arrangør er innlogget på siden. Er saken ikke avgjort, eller kan den fortsatt ankes, blir videoen liggende til den er ferdig.</p>
      <p><span>${mb(sum)} av ${cap} MB er brukt</span></p><div class="vidbar${pct > 80 ? " hot" : ""}"><i style="width:${pct.toFixed(1)}%"></i></div>
      ${done.length ? `<p>${ask("done", "Slette for godt? Sakene beholdes, men uten video.", `Slett ${done.length} videoer i ferdige saker (${mb(done.reduce((a, x) => a + +x.size, 0))})`, "")}</p>` : ""}
      ${V.length ? `<ul class="admins vidlist">${V.map((x) => `<li><span><span data-notr>${esc(x.league || "–")}</span> · ${x.no ? `<span>Sak #${x.no}</span>` : `<span>Uten sak</span>`}</span><span class="muted small">${mb(+x.size)} · ${fmtDate(x.created_at, true)}</span>
        <span class="acts"><a class="btn sm ghost" href="${esc(window.CSL_CONFIG.supabaseUrl + "/storage/v1/object/public/protest-video/" + x.name)}" target="_blank" rel="noopener">Se</a>${ask(x.name, "Slette for godt?", "Slett", "ghost")}</span></li>`).join("")}</ul>` : `<p class="muted small">Ingen videoer er lastet opp.</p>`}</section>`;
  }
  function viewAdmin(L) {
    if (!S.admins && !S.adminsLoading) { S.adminsLoading = true; DATA.listAdmins().then((a) => { S.admins = a; S.adminsLoading = false; softRender(); }).catch(() => { S.adminsLoading = false; }); }
    if (!S.stewards && !S.stewardsLoading && Array.isArray(S.protests)) { S.stewardsLoading = true; DATA.listStewards().then((a) => { S.stewards = a; S.stewardsLoading = false; softRender(); }).catch(() => { S.stewardsLoading = false; }); }
    if (S.admins && (S.stewards || !Array.isArray(S.protests)) && S.accounts == null && !S.accLoading) {
      S.accLoading = true;
      DATA.accounts([...S.admins, ...(S.stewards || [])].map((a) => a.email)).then((set) => { S.accounts = set || false; S.accLoading = false; softRender(); }).catch(() => { S.accounts = false; S.accLoading = false; });
    }
    const noAcc = (email) => S.accounts instanceof Set && !S.accounts.has(String(email).toLowerCase());
    const accTag = (email) => noAcc(email) ? ` <span class="tag noacc" title="Kan ikke logge inn ennå. Trykk «Passord» og «Sett passordet» for å lage kontoen.">ingen konto</span>` : "";
    const accHint = (list) => (list || []).some((a) => noAcc(a.email)) ? `<p class="small warnt">De som er merket «ingen konto» kan ikke logge inn ennå, og får ingen e-post. Trykk «Passord», lag et passord og trykk «Sett passordet». Da opprettes kontoen, og du gir passordet til personen.</p>` : "";
    const nameIn = (tbl, a) => `<input class="staffname" value="${esc(a.name || "")}" placeholder="Navn" maxlength="80" data-chg="staffName" data-tbl="${tbl}" data-email="${esc(a.email)}" aria-label="Navn på ${esc(a.email)}" />`;
    const stewPanel = !Array.isArray(S.protests) ? `      <section class="panel"><h3>Stewards</h3><p class="muted small">Stewards krever protestsystemet. Kjør <code>supabase/protester.sql</code> i Supabase og last siden på nytt.</p></section>` : `
      <section class="panel"><h3>Stewards</h3><p class="muted small">Stewards kan behandle og avgjøre protester, men ikke endre oppsett eller importere resultater. Arrangører kan også avgjøre protester.</p>
        ${S.stewards ? (S.stewards.length ? `<ul class="admins">${S.stewards.map((a) => `<li>${nameIn("stewards", a)}<span>${esc(a.email)}${accTag(a.email)}</span><span class="acts"><button class="btn sm ghost" data-act="pwFor" data-email="${esc(a.email)}" title="Send lenke eller sett passord">Passord</button><button class="btn sm ghost" data-act="rmSteward" data-email="${esc(a.email)}">Fjern</button></span></li>`).join("")}</ul>` : `<p class="small muted">Ingen stewards ennå.</p>`) : `<p class="muted small">Henter…</p>`}
        ${accHint(S.stewards)}${newAccBox("steward")}
        <form data-form="addSteward" class="addrow"><input id="stewardName" placeholder="navn" maxlength="80" aria-label="Navn" /><input id="stewardEmail" type="email" placeholder="e-post til ny steward" required aria-label="E-post" /><button class="btn" type="submit">Legg til</button></form>
        <p class="muted small">«Legg til» lager også kontoen med et tilfeldig passord, som du gir til stewarden. Har personen konto fra før, beholdes passordet. Førere sender inn protester uten å logge inn.</p></section>`;
    return `<div class="viewhead"><div><h2>Admin</h2><p class="muted">Brukere og tilganger. Gjelder alle ligaer, og lagres med en gang.</p></div></div>
      <div class="setup">
      <section class="panel"><h3>Arrangører</h3><p class="muted small">Disse kan logge inn og importere, redigere og slette i alle ligaer.</p>
        ${S.admins ? `<ul class="admins">${S.admins.map((a) => { const me = S.session && a.email === (S.session.user.email || "").toLowerCase();
          return `<li>${nameIn("admins", a)}<span>${esc(a.email)}${me ? ` <span class="tag">deg</span>` : accTag(a.email)}</span>${me ? "" : `<span class="acts"><button class="btn sm ghost" data-act="pwFor" data-email="${esc(a.email)}" title="Send lenke eller sett passord">Passord</button><button class="btn sm ghost" data-act="rmAdmin" data-email="${esc(a.email)}">Fjern</button></span>`}</li>`; }).join("")}</ul>`
          : `<p class="muted small">Henter…</p>`}
        ${accHint(S.admins)}${newAccBox("admin")}
        <form data-form="addAdmin" class="addrow"><input id="adminName" placeholder="navn" maxlength="80" aria-label="Navn" /><input id="adminEmail" type="email" placeholder="e-post til ny arrangør" required aria-label="E-post" /><button class="btn" type="submit">Legg til</button></form>
        <p class="muted small">«Legg til» lager også kontoen med et tilfeldig passord, som du gir til personen. Har personen konto fra før, beholdes passordet. Det sendes ingen e-post.</p></section>
      <section class="panel" id="pwPanel"><h3>Passord for brukere</h3>
        <p class="muted small">Lag konto til en ny arrangør eller steward, eller hjelp en som har glemt passordet. «Sett passordet» lager kontoen hvis den ikke finnes, og du gir passordet til personen. «Send lenke» virker bare for en konto som finnes.</p>
        <form data-form="adminPw" class="stack">
          <label class="fld"><span>E-post</span><input id="apEmail" type="email" required autocomplete="off" value="${esc(S.pwEmail || "")}" /></label>
          <label class="fld"><span>Midlertidig passord (minst 8 tegn)</span><span class="pwrow"><input id="apPw" type="text" minlength="8" autocomplete="new-password" spellcheck="false" value="${esc(S.pwSuggest || "")}" /><button class="btn sm ghost" type="button" data-act="genPw">Lag forslag</button></span></label>
          <div class="row"><button class="btn" type="submit" data-v="link">Send lenke for nytt passord</button><button class="btn primary" type="submit" data-v="set">Sett passordet</button></div>
        </form>
        <p class="muted small">Supabase sender bare noen få e-poster i timen med den innebygde e-posttjenesten, og e-posten kommer ikke alltid fram. Med midlertidig passord kan personen logge inn med en gang, og bytte passord ved å trykke på e-postadressen sin øverst.</p></section>
      ${stewPanel}
      <section class="panel"><h3>Hall of Fame</h3>${S.hallCfg ? `
        <label class="chk"><input type="checkbox" data-chg="hallPublic" ${S.hallCfg.public ? "checked" : ""} /> Vis Hall of Fame for alle</label>
        <p class="muted small">${S.hallCfg.public ? "Alle som åpner nettsiden ser Hall of Fame, Race podiums og Sesonger." : "Bare innloggede arrangører ser siden. Sett på haken når den er klar for alle."}</p>`
        : `<p class="muted small">Hall of Fame er ikke satt opp i databasen ennå. Kjør <code>supabase/hall-of-fame.sql</code> i Supabase og last siden på nytt.</p>`}</section>
      ${videoPanel()}
      </div>`;
  }
  function setDraft(path, val) {
    const D = S.draft; if (!D) return;
    if (path === "scaleText") { D.scale = String(val).split(/[,;\s]+/).map((x) => parseFloat(x.replace(",", "."))).filter((x) => isFinite(x)); return; }
    if (path === "protests.rulesText") { D.protests.rules = String(val).split("\n").map((x) => x.trim()).filter((x) => x && !/^99\s+annet$/i.test(x)); return; }
    if (path === "protests.kindsText") { D.protests.kinds = String(val).split("\n").map((x) => x.trim()).filter(Boolean); return; }
    if (path === "protests.responseH") val = Math.max(0, parseInt(val, 10) || 0);
    if (/^protests\.(deadlineH|appealH|perRound)$/.test(path)) val = Math.max(1, parseInt(val, 10) || 1);
    const p = path.split("."); let o = D;
    for (let i = 0; i < p.length - 1; i++) o = o[p[i]];
    o[p[p.length - 1]] = val;
  }

  /* ---------------- eksport ---------------- */
  async function doExport(kind, fmt) {
    const L = league(); if (!L || !S.dl || !S.canWrite) return;
    S.busy = fmt; render();
    try {
      if (kind.startsWith("hall")) {
        const m = hallModel(kind.slice(5)); m.theme = "hall";
        await S.dl.save({ filename: m.file + "." + fmt, data: fmt === "png" ? await EXPORT.png(m, CSL_LOGO) : fmt === "pdf" ? await EXPORT.pdf([m], CSL_LOGO) : await EXPORT.xlsx([m]) });
        toast("Filen er lastet ned."); return;
      }
      const d2on = L.d2 && L.d2.enabled;
      const slug = (s) => String(s).normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_");
      let models = [], name = slug(L.name);
      if (fmt === "sdk") {
        const res = kind === "race" ? S.results[S.sel] : null; if (kind === "race" && !res) return;
        const out = CORE.sdkCsv(L, S.results, S.drivers, pensByRid(), res ? S.sel : null);
        await S.dl.save({ filename: name + (res ? `_R${res.round}_${slug(raceLabel(L, res.race))}` : "_Standings") + "_SDK.csv", data: new Blob([out.text], { type: "text/csv;charset=utf-8" }) });
        const n = out.noCust.length;
        toast(n ? `Filen er lastet ned. ${n} fører${n > 1 ? "e" : ""} mangler iRacing-ID og blir ikke koblet i SDK: ${out.noCust.slice(0, 3).join(", ")}${n > 3 ? " …" : ""}` : "Filen for SDK er lastet ned.", n ? "err" : undefined);
        return;
      }
      const toModel = (m) => ({ title: m.title, sheet: m.sheet, columns: m.columns, groups: m.groups, rows: m.rows2 || m.rows, styles: m.styles, note: m.note });
      if (kind === "st") { models = [toModel(standingsModel(L, d2on ? S.stMode : "all"))]; name += "_Standings" + (S.stMode === "d2" && d2on ? "_Div2" : ""); if (fmt === "xlsx" && d2on) models = [toModel(standingsModel(L, "all")), toModel(standingsModel(L, "d2"))]; }
      else if (kind === "race") {
        const res = S.results[S.sel]; if (!res) return;
        const mode = d2on ? S.resMode : "all";
        models = fmt === "png" ? [toModel(raceModel(L, res, mode))] : [toModel(raceModel(L, res, "all"))].concat(d2on ? [toModel(raceModel(L, res, "d2"))] : []);
        name += `_R${res.round}_${slug(raceLabel(L, res.race))}${fmt === "png" && mode === "d2" ? "_Div2" : ""}`;
      } else if (kind === "season") {
        models = [toModel(standingsModel(L, "all"))].concat(d2on ? [toModel(standingsModel(L, "d2"))] : []);
        CORE.raceKeys(L).forEach((k) => { const res = S.results[k.id]; if (res) { models.push(toModel(raceModel(L, res, "all"))); if (d2on) models.push(toModel(raceModel(L, res, "d2"))); } });
        name += "_Sesong";
      }
      let data, ext = fmt;
      models.forEach((m) => { m.theme = L.theme || "csl"; });
      if (fmt === "png") data = await EXPORT.png(models[0], logoOf(L));
      else if (fmt === "pdf") data = await EXPORT.pdf(models, logoOf(L));
      else if (fmt === "xlsx") data = await EXPORT.xlsx(models);
      else if (fmt === "csv") data = EXPORT.csv(models[0]);
      await S.dl.save({ filename: name + "." + ext, data });
      toast("Filen er lastet ned.");
    } catch (e) {
      if (e && e.code === "declined") {} else if (e && e.code === "rate_limited") toast("En nedlasting venter allerede på svar.", "err");
      else toast((e && e.message) || "Eksporten feilet.", "err");
    } finally { S.busy = ""; render(); }
  }

  /* ---------------- hendelser ---------------- */
  const ACT = {
    lang: (b) => I18N.set(b.dataset.v),
    home: () => { S.login = false; S.newLeague = false; S.confirm = null; S.tab = "standings"; render(); window.scrollTo(0, 0); },
    relToggle: () => { S.relOpen = !S.relOpen; if (S.relOpen) { try { localStorage.setItem("csl-relseen", APP_VERSION); } catch (e) {} } render(); },
    login: () => { S.login = true; S.loginMode = "in"; S.loginSent = ""; render(); },
    closeLogin: () => { S.login = false; S.changePw = false; render(); },
    changePw: () => { S.login = true; S.loginMode = "newpw"; S.changePw = true; render(); },
    loginMode: (b) => { const e = $("#loginEmail"); if (e) S.loginEmail = e.value.trim(); S.loginMode = b.dataset.v; render(); },
    logout: async () => { await S.sb.auth.signOut(); S.session = null; S.canWrite = false; if (["import", "setup", "admin"].includes(S.tab)) S.tab = "standings"; render(); },
    rmAdmin: async (b) => { const ok = await write(() => DATA.removeAdmin(b.dataset.email), "Arrangøren er fjernet."); if (ok) { S.admins = null; render(); } },
    tab: (b) => { S.tab = b.dataset.v; S.confirm = null; render(); window.scrollTo(0, 0); },
    stMode: (b) => { S.stMode = b.dataset.v; render(); },
    viewMode: (b) => { store.set("csl-" + b.dataset.k + "view", b.dataset.v); render(); },
    stOpen: (b) => { const k = b.dataset.v; S.stOpen = S.stOpen || new Set(); S.stOpen.has(k) ? S.stOpen.delete(k) : S.stOpen.add(k); render(); },
    resMode: (b) => { S.resMode = b.dataset.v; render(); },
    sel: (b) => { if (!b.dataset.v) return; S.sel = b.dataset.v; S.confirm = null; render(); },
    newLeague: () => { S.newLeague = true; render(); },
    cancelNew: () => { S.newLeague = false; render(); },
    importFor: (b) => { S.imp.round = +b.dataset.round; S.imp.race = b.dataset.race; S.tab = "import"; render(); },
    togglePaste: () => { S.imp.paste = !S.imp.paste; render(); },
    parsePaste: () => { const t = $("#pasteBox"); if (t && t.value.trim()) parseInto(t.value, ""); },
    clearImport: () => { S.imp.parsed = null; S.imp.file = ""; S.imp.err = ""; S.imp.sess = 0; S.imp.saved = []; render(); },
    saveImport: () => saveImport(),
    saveAllImport: () => saveAllImport(),
    saveClubsOnly: () => saveClubsOnly(),
    export: (b) => doExport(b.dataset.kind, b.dataset.fmt),
    hallMode: (b) => { S.hallMode = b.dataset.v; S.hallOpen = null; render(); },
    hallOpen: (b) => { S.hallOpen = S.hallOpen === b.dataset.v ? null : b.dataset.v; render(); },
    hallSame: (b) => setAlias(b.dataset.from, b.dataset.to, "Svaret er lagret."),
    hallSplit: (b) => { const al = { ...S.hallCfg.aliases }; al[b.dataset.key] = (HALL.namesOf(hallAll()).get(b.dataset.key) || { name: b.dataset.key }).name; saveHallCfg({ aliases: al }, "Navnene telles hver for seg igjen."); },
    hedNew: () => openHed({}),
    hedEdit: (b) => { const s = S.hall.series.find((x) => x.id === b.dataset.id); if (s) openHed(JSON.parse(JSON.stringify({ id: s.id, leagueId: s.league_id, name: s.name, car: s.car, start_m: s.start_m, end_m: s.end_m, podium: s.podium, races: s.races, manual: true }))); },
    hedClose: (b) => { const s = S.hall.live.find((x) => x.leagueId === b.dataset.id); if (s) openHed(JSON.parse(JSON.stringify({ leagueId: s.leagueId, name: s.name, start_m: s.start_m, end_m: s.end_m, podium: s.final.map(hallName), races: s.races.map((r) => ({ ...r, p: r.p.map((n) => (n ? hallName(n) : n)) })), clubs: s.clubs, done: s.done, total: s.total, open: s.open, manual: true }))); },
    hedCancel: () => { S.hed = null; S.confirm = null; render(); },
    hedSave: () => saveHed(),
    hedAddRace: () => { S.hed.races.push({ l: "", t: "", p: ["", "", ""] }); render(); },
    hedRmRace: (b) => { const D = S.hed, r = D.races.splice(+b.dataset.i, 1)[0]; if (r && r.id) (D.gone = D.gone || []).push(r.id); if (!D.manual) hedFinal(); render(); },
    hedAskDel: () => { S.confirm = "hedDel"; render(); },
    hedDel: async () => { const D = S.hed; S.confirm = null; const ok = await write(() => DATA.deleteHallSeries(D.id), D.leagueId ? "Sesongen er låst opp." : "Sesongen er slettet."); if (ok) { S.hed = null; S.hall = null; } render(); },
    cancelConfirm: () => { S.confirm = null; render(); },
    askDelRes: () => { S.confirm = "delRes:" + S.sel; render(); },
    delRes: async () => { const L = league(); S.confirm = null; await write(() => S.db.doc("leagues/" + L.id + "/results/" + S.sel).delete(), "Resultatet er slettet."); render(); },
    askDelDrv: (b) => { S.confirm = "delDrv:" + b.dataset.id; render(); },
    drvMode: (b) => { S.drvAll = b.dataset.v === "all"; S.allDrv = null; S.allDrvFail = false; S.confirm = null; render(); },
    askDcOff: (b) => { S.confirm = "dcOff:" + b.dataset.v; render(); },
    dcSave: async (b) => {
      const k = b.dataset.v, L = league(), url = $("#dcUrl-" + k).value.trim().replace(/\?.*$/, "").replace(/\/$/, "");
      if (!/^https:\/\/((ptb|canary)\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(url)) return toast("Lim inn hele webhook-adressen fra Discord. Den begynner med https://discord.com/api/webhooks/", "err");
      if (S.dc && S.dc[k === "st" ? "hook" : "st"] === url) return toast("Denne webhooken er alt i bruk for den andre kanalen. Lag en ny webhook i riktig kanal.", "err");
      const ok = await write(() => DATA.setDiscordHook(L.id, url, k === "st"), "Discord-varsler er slått på. Send en testmelding for å sjekke.");
      if (ok && S.dc && S.dc.lid === L.id) S.dc[k] = url;
      render();
    },
    dcOff: async (b) => {
      const k = b.dataset.v, L = league(); S.confirm = null;
      const ok = await write(() => DATA.setDiscordHook(L.id, "", k === "st"), "Discord-varsler er slått av.");
      if (ok && S.dc && S.dc.lid === L.id) S.dc[k] = "";
      render();
    },
    dcTest: async (b) => {
      const k = b.dataset.v, L = league(), dc = S.dc; if (!dc || dc.busy) return;
      dc.busy = k; render();
      let st = null;
      const ok = await write(async () => { st = await DATA.testDiscord(L.id, k === "st"); }, null);
      dc.busy = false; render();
      if (!ok) return;
      if (st >= 200 && st < 300) toast("Testmeldingen er levert til Discord.");
      else if (st === 401 || st === 404) toast("Discord kjenner ikke webhooken. Den er trolig slettet. Slå av varsler og lim inn en ny adresse.", "err");
      else toast("Fikk ikke bekreftet at meldingen kom fram. Se i Discord-kanalen, og prøv igjen om litt.", "err");
    },
    askDelAllDrv: () => { S.confirm = "delAllDrv"; render(); },
    delAllDrv: async () => { const L = league(); S.confirm = null; await write(() => DATA.deleteAllDrivers(L.id), "Alle førerne er slettet."); },
    delDrv: async (b) => { const L = league(); S.confirm = null; await write(() => S.db.doc("leagues/" + L.id + "/drivers/" + b.dataset.id).delete(), "Føreren er slettet."); },
    askDelLeague: () => { S.confirm = "delLeague"; render(); },
    delLeague: async () => {
      const L = league(); S.confirm = null;
      await write(async () => {
        await S.db.doc("leagues/" + L.id).delete();
      }, "Ligaen er slettet.");
      S.lid = null; S.tab = "standings";
    },
    cbWhy: (b) => toast(b.dataset.msg),
    openCase: (b) => {
      const p = findCase(b.dataset.no); if (!p) return toast("Fant ikke sak #" + b.dataset.no + ".", "err");
      stopUpload(); S.tab = "protests"; S.pv.mode = "case"; S.pv.id = p.id; S.reply = null; S.dec = null; render(); window.scrollTo(0, 0);
    },
    vidMode: (b) => vidEdit((v) => { v[+b.dataset.i].mode = b.dataset.v; }),
    vidClear: (b) => vidEdit((v) => { v[+b.dataset.i].file = null; v[+b.dataset.i].up = ""; }),
    vidDel: (b) => vidEdit((v) => { v.splice(+b.dataset.i, 1); }),
    vidAdd: () => { vidEdit((v) => { if (v.length < vidMax()) v.push({ mode: v[v.length - 1].mode }); }); const el = [...document.querySelectorAll("[data-vlink]")].pop(); if (el && +el.dataset.vlink === vidsOf(vidForm() || {}).length - 1) el.focus(); },
    askDelVid: (b) => { S.confirm = "delVid:" + b.dataset.v; render(); },
    delVid: async (b) => {
      const v = b.dataset.v, names = v === "done" ? (S.videos || []).filter((x) => x.done).map((x) => x.name) : [v];
      S.confirm = null; S.busy = "delVid"; render();
      await write(() => DATA.deleteVideos(names), names.length === 1 ? "Videoen er slettet." : names.length + " videoer er slettet.");
      S.busy = ""; S.videos = undefined; S.vup = null; if (S.lid) await loadProtestData(S.lid); render();
    },
    askDelCase: () => { S.confirm = "delCase:" + S.pv.id; render(); },
    delCase: async () => {
      const L = league(), id = S.pv.id, p = (S.protests || []).find((x) => x.id === id); S.confirm = null;
      const vids = [...new Set([p, ...S.pevents.filter((e) => e.protest_id === id)].flatMap((x) => DATA.videoList(x && x.video)).map(DATA.videoName).filter(Boolean))];
      const ok = await write(() => DATA.deleteProtest(id), "Saken er slettet.");
      if (ok && vids.length) { await write(() => DATA.deleteVideos(vids), null); S.videos = undefined; }
      if (ok) { await loadProtestData(L.id); S.pv.mode = "list"; S.pv.id = null; } render();
    },
    pList: () => { stopUpload(); S.pv.mode = "list"; S.pv.id = null; S.reply = null; render(); window.scrollTo(0, 0); },
    newProtest: (b) => {
      const rid = b && b.dataset.rid, L = league();
      stopUpload(); S.tab = "protests"; S.pv = { ...S.pv, mode: "new" };
      S.pf = rid && L && protestCfg(L).enabled ? { chosen: true, rid, by: "", byNum: "", against: "", againstNum: "", kind: "", lap: "", replay: "", descr: "", video: "" } : null;
      render(); window.scrollTo(0, 0);
    },
    pFilterDrv: (b) => { S.tab = "protests"; S.pv = { mode: "list", id: null, f: { rid: "", no: "", drv: b.dataset.name, st: "" } }; render(); window.scrollTo(0, 0); },
    reply: (b) => { S.reply = { id: S.pv.id, kind: b.dataset.v }; render(); const t = $("#rpText"); if (t) t.focus(); },
    replyCancel: () => { stopUpload(); S.reply = null; render(); },
    pAssess: () => { const p = (S.protests || []).find((x) => x.id === S.pv.id); if (!p) return; const m = myAssess(p); S.assess = { id: p.id, sug: m ? m.sug : "", pen: m ? m.pen : "", comment: m ? m.comment : "" }; render(); const f = $("#asSug"); if (f) f.scrollIntoView({ behavior: "smooth", block: "center" }); },
    assessCancel: () => { S.assess = null; render(); },
    decDraft: async () => {
      const L = league(), D = S.dec, p = (S.protests || []).find((x) => x.id === (D && D.id)); if (!p || !D) return;
      const sum = decSummary(formDecision(p, D)) + (ruleText(D) ? " · " + ruleText(D) : "");
      const d = { ...D }; delete d.id;
      S.busy = "draft"; render();
      const ok = await write(async () => {
        if (p.status === "submitted") await DATA.updateProtest(p.id, { status: "review" });
        await DATA.addEvents([{ protest_id: p.id, league_id: L.id, kind: "draft", author: "Stewards", round: p.round, private: true, text: JSON.stringify({ sum, d }) }]);
      }, "Utkastet er lagret. Det er ikke publisert.");
      S.busy = "";
      if (ok) await loadProtestData(L.id);
      render();
    },
    pDecide: () => { S.pv.mode = "decide"; S.dec = null; S.confirm = null; render(); window.scrollTo(0, 0); },
    decPen: (b) => {
      const D = S.dec; if (!D) return;
      const f = b.dataset.v; D[f] = !D[f];
      if (f === "dsq" && D.dsq) { D.pts = false; D.time = false; }
      if (f !== "dsq" && D[f]) D.dsq = false;
      render();
    },
    decEach: (b) => {
      const D = S.dec; if (!D) return;
      const id = b.dataset.id, k = b.dataset.f, e = { ...eachOf(D, id) };
      if (k === "o") e.o = b.dataset.v;
      else { e[k] = !e[k]; if (k === "dsq" && e.dsq) { e.pts = false; e.time = false; } if (k !== "dsq" && e[k]) e.dsq = false; }
      D.each = { ...(D.each || {}), [id]: e };
      render();
    },
    decSet: (b) => {
      const D = S.dec; if (!D) return;
      D[b.dataset.f] = b.dataset.v;
      if (b.dataset.f === "outcome") D.refund = ["pen", "warn"].includes(b.dataset.v);
      render();
    },
    pStatus: async (b) => {
      const L = league(), p = (S.protests || []).find((x) => x.id === S.pv.id); if (!p) return;
      const v = b.dataset.v, status = v === "reopened" ? "review" : v;
      await write(async () => {
        await DATA.updateProtest(p.id, { status });
        await DATA.addEvents([{ protest_id: p.id, league_id: L.id, kind: v, author: "Stewards", round: p.round }]);
      }, { review: "Saken er merket som under behandling.", closed: "Saken er lukket.", reopened: "Saken er gjenåpnet." }[v]);
      await loadProtestData(L.id); render();
    },
    pwFor: (b) => {
      S.pwEmail = b.dataset.email;
      if (S.tab !== "admin") { S.tab = "admin"; render(); }
      const e = $("#apEmail"); if (e) { e.value = b.dataset.email; $("#pwPanel").scrollIntoView({ behavior: "smooth", block: "center" }); const p = $("#apPw"); if (p) p.focus(); }
    },
    genPw: () => genPw(),
    schedRes: (b) => { S.tab = "results"; S.sel = b.dataset.v; render(); window.scrollTo(0, 0); },
    copyLink: async (b) => { try { await navigator.clipboard.writeText(b.dataset.url); toast("Lenken er kopiert."); } catch (e) { toast("Kunne ikke kopiere. Merk lenken og kopier den selv.", "err"); } },
    copyNewAcc: async () => {
      const N = S.newAcc; if (!N) return;
      const txt = "CSL Resultater: " + location.origin + location.pathname + "\nE-post: " + N.email + "\nPassord: " + N.pw;
      try { await navigator.clipboard.writeText(txt); toast("Innloggingen er kopiert."); } catch (e) { toast("Kunne ikke kopiere. Merk passordet og kopier det selv.", "err"); }
    },
    hideNewAcc: () => { S.newAcc = null; render(); },
    rmSteward: async (b) => { const ok = await write(() => DATA.removeSteward(b.dataset.email), "Stewarden er fjernet."); if (ok) { S.stewards = null; render(); } },
    addRace: () => { const D = S.draft; let k = "R" + (D.races.length + 1); while (D.races.find((r) => r.key === k)) k += "x"; D.races.push({ key: k, label: "Race " + (D.races.length + 1), short: "R" + (D.races.length + 1) }); render(); },
    rmRace: (b) => { S.draft.races.splice(+b.dataset.i, 1); render(); },
    addRd: () => { const D = S.draft; D.raceday = D.raceday || []; D.raceday.push({ session: "", min: "", info: "" }); render(); },
    rmRd: (b) => { S.draft.raceday.splice(+b.dataset.i, 1); render(); },
    logoReset: () => { S.draft.logo = ""; render(); },
    saveSetup: async () => {
      S.vup = null; // «Førere kan laste opp video» kan være endret
      const L = league(), D = S.draft;
      if (!D.name.trim()) return toast("Serien må ha et navn.", "err");
      if (!D.scale.length) return toast("Poengskalaen er tom. Skriv inn poeng skilt med komma.", "err");
      D.slug = slugify(D.slug || "");
      const newSlug = D.slug || slugify(D.name) || L.id;
      const clash = S.leagues.find((l) => l.id !== L.id && leagueSlug(l) === newSlug);
      if (clash) return toast("Lenkenavnet «" + newSlug + "» brukes allerede av «" + clash.name + "». Velg et annet lenkenavn.", "err");
      const lost = Object.values(S.results).filter((r) => r.round > D.rounds.length || !D.races.find((x) => x.key === r.race)).length;
      const prog = racedayOf(D).map((x) => ({ session: String(x.session || "").trim(), min: Math.max(0, parseInt(x.min, 10) || 0), info: String(x.info || "").trim() }));
      D.rounds.forEach((rd) => {
        if (!rd.race && racedayRaceStart(rd, prog)) rd.race = racedayRaceStart(rd, prog);
        const e = racedayEnd(rd, prog);
        if (e) rd.end = e; else if (rd.race) rd.end = rd.race;
      });
      const patch = { raceday: prog, name: D.name.trim(), races: D.races, rounds: D.rounds, scale: D.scale, d2: D.d2, bestOf: +D.bestOf || 0, carBonus: { enabled: !!D.carBonus.enabled, pts: Math.max(0, +D.carBonus.pts || 0), min: Math.max(0, parseInt(D.carBonus.min, 10) || 0), per: ["round", "race"].includes(D.carBonus.per) ? D.carBonus.per : "season" }, stStyle: ["A", "B", "C"].includes(D.stStyle) ? D.stStyle : "", slug: D.slug || "", theme: EXPORT.THEMES[D.theme] ? D.theme : "csl", hidden: !!D.hidden, hall: D.hall !== false, test: !!D.hidden && !!D.test, logo: D.logo || "" };
      if (D.protests) { if (!D.protests.kinds.length) D.protests.kinds = ["Annet"]; patch.protests = D.protests; }
      const ok = await write(() => S.db.doc("leagues/" + L.id).update(patch), "Oppsettet er lagret.");
      // Oppdater ligaen i minnet med en gang, ellers bygges skjemaet på nytt fra de gamle verdiene
      if (ok) { Object.assign(L, JSON.parse(JSON.stringify(patch))); S.draft = null; if (lost) toast(`Lagret. ${lost} resultat(er) hører til runder eller løp som er fjernet og vises ikke lenger.`); render(); }
    },
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
    const f = ACT[b.dataset.act]; if (f) { e.preventDefault(); f(b, e); }
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target.closest("[data-form]"); if (!f) return; e.preventDefault();
    const authErr = (error) => {
      const m = (error && error.message) || "";
      if (/invalid login credentials/i.test(m)) return "Feil e-post eller passord.";
      if (/email not confirmed/i.test(m)) return "E-postadressen er ikke bekreftet. Slå av «Confirm email» i Supabase, eller trykk på lenken i e-posten.";
      if (/already registered|already exists/i.test(m)) return "Kontoen finnes allerede. Logg inn, eller bruk «Glemt passord?».";
      if (/rate|too many/i.test(m)) return "For mange forsøk. Vent litt og prøv igjen.";
      if (/password/i.test(m)) return "Passordet er for svakt. Bruk minst 8 tegn.";
      return m || "Noe gikk galt. Prøv igjen.";
    };
    const pwPair = () => { const a = $("#pw1").value, b = $("#pw2").value; if (a !== b) { toast("Passordene er ikke like.", "err"); return null; } return a; };
    if (f.dataset.form === "login") {
      const email = $("#loginEmail").value.trim(), password = $("#loginPw").value; S.loginEmail = email;
      S.busy = "login"; render();
      const { error } = await S.sb.auth.signInWithPassword({ email, password });
      S.busy = "";
      if (error) { toast(authErr(error), "err"); render(); const p = $("#loginPw"); if (p) p.focus(); return; }
      S.login = false; render(); return;
    }
    if (f.dataset.form === "signup") {
      const email = $("#loginEmail").value.trim(), password = pwPair(); S.loginEmail = email; if (!password) return;
      S.busy = "login"; render();
      const { data, error } = await S.sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
      S.busy = "";
      if (error) { toast(authErr(error), "err"); render(); return; }
      if (!data.session) { S.loginSent = email; S.loginMode = "sent"; toast("Kontoen er opprettet. Bekreft e-postadressen via lenken i e-posten."); render(); return; }
      S.login = false; toast("Kontoen er opprettet, og du er logget inn."); render(); return;
    }
    if (f.dataset.form === "forgot") {
      const email = $("#loginEmail").value.trim(); S.loginEmail = email;
      S.busy = "login"; render();
      const { error } = await S.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      S.busy = "";
      if (error) { toast(authErr(error), "err"); render(); return; }
      S.loginSent = email; S.loginMode = "sent"; render(); return;
    }
    if (f.dataset.form === "newpw") {
      const password = pwPair(); if (!password) return;
      S.busy = "login"; render();
      const { error } = await S.sb.auth.updateUser({ password });
      S.busy = "";
      if (error) { toast(authErr(error), "err"); render(); return; }
      S.login = false; S.loginMode = "in"; S.changePw = false; toast("Passordet er lagret."); checkAdmin(); return;
    }
    if (f.dataset.form === "protest") {
      const L = league(), F = S.pf; if (!L || !F) return;
      const val = (id) => ($("#" + id) ? $("#" + id).value.trim() : "");
      if (val("pfWebsite")) return; // skjult felt som bare roboter fyller ut
      Object.assign(F, { rid: val("pfRid"), by: val("pfBy"), byNum: val("pfByNum"), against: val("pfAgainst"), againstNum: val("pfAgainstNum"), kind: val("pfKind"),
        lap: val("pfLap"), replay: val("pfReplay"), descr: val("pfDescr") });
      keepVids(F);
      const k = CORE.raceKeys(L).find((x) => x.id === F.rid);
      if (!k) return toast("Velg løpet.", "err");
      if (!F.by) return toast("Velg hvem protesten er fra under «Protest av».", "err");
      const isRC = S.canSteward && RC.includes(F.by);
      const ags = F.multi ? (F.ags || []).slice() : F.against ? [F.against] : [];
      if (!ags.length) return toast(F.multi ? "Kryss av minst én fører du protesterer mot." : "Velg føreren du protesterer mot.", "err");
      const ve = vidError(L, F, protestCfg(L).video === "req"); if (ve) return toast(ve, "err");
      if (S.busy) return;
      S.busy = "protest"; render();
      const video = await sendVideos(L, F);
      if (S.pf !== F || S.lid !== L.id) return; // skjemaet ble lukket mens videoen ble lastet opp
      if (video === null) { S.busy = ""; render(); return; }
      let no = null;
      const pf = { round: k.round, race: k.race, by: F.by, byNum: isRC ? "" : F.byNum, against: ags[0], againstNum: F.multi ? driverNum(ags[0]) : F.againstNum,
        more: ags.slice(1), kind: F.kind, lap: F.lap === "" ? null : +F.lap, replay: F.replay, descr: F.descr, video };
      const ok = await write(async () => { no = isRC
        ? await DATA.stewardProtest(L.id, { ...pf, againstName: driverName(ags[0], ""), more: pf.more.map((id) => ({ id, name: driverName(id, "") })) })
        : await DATA.fileProtest(L.id, pf); }, null);
      S.busy = "";
      if (ok) {
        toast("Protesten er sendt inn som sak #" + no + ".");
        S.pf = null; await loadProtestData(L.id);
        const p = findCase(no); S.pv.mode = p ? "case" : "list"; S.pv.id = p ? p.id : null; window.scrollTo(0, 0);
      }
      render(); return;
    }
    if (f.dataset.form === "reply") {
      const L = league(), R = S.reply; if (!R) return;
      keepReply();
      const text = R.text.trim(), drv = R.driver, ve = vidError(L, R, false);
      if (!drv) return toast("Velg hvem du er.", "err");
      if (!text) return toast("Skriv en tekst.", "err");
      if (ve) return toast(ve, "err");
      if (S.busy) return;
      S.busy = "reply"; render();
      const video = await sendVideos(L, R);
      if (S.reply !== R) return; // svaret ble avbrutt mens videoen ble lastet opp
      if (video === null) { S.busy = ""; render(); return; }
      const ok = await write(() => DATA.protestReply(R.id, drv, R.kind, text, video), R.kind === "appeal" ? "Anken er sendt inn." : "Svaret er sendt til stewards.");
      S.busy = "";
      if (ok) { S.reply = null; S.quota = {}; await loadProtestData(L.id); }
      render(); return;
    }
    if (f.dataset.form === "assess") {
      const L = league(), p = (S.protests || []).find((x) => x.id === (S.assess && S.assess.id)); if (!p) return;
      const sug = $("#asSug").value, pen = $("#asPen").value.trim(), comment = $("#asComment").value.trim();
      if (!sug) return toast("Velg forslag til utfall.", "err");
      S.busy = "assess"; render();
      const ok = await write(async () => {
        if (p.status === "submitted") await DATA.updateProtest(p.id, { status: "review" });
        await DATA.addEvents([{ protest_id: p.id, league_id: L.id, kind: "assess", author: "Stewards", round: p.round, private: true,
          text: JSON.stringify({ sum: (SUG[sug] || sug) + (pen ? " · " + pen : ""), sug, pen, comment, d: null }) }]);
      }, "Vurderingen er lagret. Bare stewards ser den.");
      S.busy = "";
      if (ok) { S.assess = null; await loadProtestData(L.id); }
      render(); return;
    }
    if (f.dataset.form === "decide") {
      const L = league(), D = S.dec, p = (S.protests || []).find((x) => x.id === (D && D.id)); if (!p || !D) return;
      const cfg = protestCfg(L);
      const who = D.outcome === "pen" || D.outcome === "warn";
      const fd = formDecision(p, D);
      if (who && !fd.items.length) return toast("Kryss av hvem avgjørelsen gjelder.", "err");
      if (fd.per && fd.outcome === "nfa") return toast("Velg advarsel eller straff for minst én fører, eller velg «Ingen videre handling».", "err");
      if (fd.items.some((w) => w.outcome === "pen" && !w.pens.length) || (!fd.per && D.outcome === "pen" && !fd.pens.length)) return toast("Velg minst én straff med et tall over 0.", "err");
      if (who && !D.ruleSel) return toast("Velg hvilken regel som er brutt.", "err");
      if (D.ruleSel === CORE.RULE_OTHER && !(D.ruleOther || "").trim()) return toast("Skriv hvilken regel det gjelder under «99 Annet».", "err");
      const rs = respInfo(L, p);
      if (rs && rs.early && S.confirm !== "early:" + p.id) { S.confirm = "early:" + p.id; render(); const bx = $("#earlyBox"); if (bx) bx.scrollIntoView({ block: "center" }); return; }
      S.confirm = null;
      const appealed = p.status === "appealed";
      const decision = {
        outcome: fd.outcome, ...(fd.per ? { per: true } : {}), drivers: fd.drivers, driver: fd.driver, driverName: fd.driverName,
        pens: fd.pens, pen: fd.pen, apply: fd.apply, rule: ruleText(D), reason: (D.reason || "").trim(), refund: !!D.refund,
        at: new Date().toISOString(), prev: appealed ? p.decision : null,
      };
      const evs = [{ protest_id: p.id, league_id: L.id, kind: "decision", author: "Stewards", round: p.round,
        text: decSummary(decision) + (decision.reason ? "\n" + decision.reason : "") }];
      if (decision.refund) {
        const target = appealed ? p.appeal_by : p.by_driver;
        const mine = S.pevents.filter((e) => e.protest_id === p.id && e.by_driver === target);
        const lastFiling = mine.filter((e) => e.kind === (appealed ? "appeal" : "submitted")).pop();
        const already = lastFiling && mine.some((e) => e.kind === "refund" && e.id > lastFiling.id);
        if (target && lastFiling && !already) evs.push({ protest_id: p.id, league_id: L.id, kind: "refund", author: "Stewards", by_driver: target, round: p.round, token: 1, text: driverName(target, "") });
      }
      S.busy = "decide"; render();
      const ok = await write(async () => {
        await DATA.addEvents(evs);
        await DATA.updateProtest(p.id, { status: "decided", decision, appeal_until: appealed ? null : new Date(Date.now() + (+cfg.appealH || 0) * 3600000).toISOString() });
      }, "Avgjørelsen er publisert.");
      S.busy = "";
      if (ok) { S.dec = null; await loadProtestData(L.id); S.pv.mode = "case"; window.scrollTo(0, 0); }
      render(); return;
    }
    if (f.dataset.form === "adminPw") {
      const email = $("#apEmail").value.trim(), pw = $("#apPw").value, how = (e.submitter && e.submitter.dataset.v) || "set";
      S.pwEmail = email; if (!email) return;
      if (how === "link") {
        const set = await DATA.accounts([email]).catch(() => null);
        if (set && !set.has(email.toLowerCase())) { toast(email + " har ingen konto ennå, så ingen e-post kan sendes. Lag et passord og trykk «Sett passordet», så opprettes kontoen.", "err"); return; }
        await write(() => DATA.sendReset(email, location.origin + location.pathname), "Lenken er sendt til " + email + ", hvis kontoen finnes.");
        return;
      }
      if (pw.length < 8) { toast("Passordet må ha minst 8 tegn. Trykk «Lag forslag» for et tilfeldig passord.", "err"); return; }
      const cfg = window.CSL_CONFIG || {};
      let res = "";
      const ok = await write(async () => { res = await DATA.setPassword(email, pw, cfg.supabaseUrl, cfg.supabaseAnonKey); }, null);
      if (ok) { toast(res === "created" ? "Kontoen er opprettet med passordet. Gi det til personen." : "Passordet er satt. Gi det til personen."); $("#apPw").value = ""; S.pwSuggest = ""; if (res === "created") { S.accounts = null; render(); } }
      return;
    }
    if (f.dataset.form === "addSteward") {
      const email = $("#stewardEmail").value.trim(); if (!email) return;
      const ok = await write(() => DATA.addSteward(email, $("#stewardName").value), null);
      if (ok) { S.stewards = null; S.accounts = null; render(); await afterAdd(email, "Stewarden", "steward"); }
      return;
    }
    if (f.dataset.form === "addAdmin") {
      const email = $("#adminEmail").value.trim(); if (!email) return;
      const ok = await write(() => DATA.addAdmin(email, $("#adminName").value), null);
      if (ok) { S.admins = null; S.accounts = null; render(); await afterAdd(email, "Arrangøren", "admin"); }
      return;
    }
    if (f.dataset.form === "newLeague") {
      const name = $("#nlName").value.trim(); if (!name) return;
      const L = league(); const copy = $("#nlCopy") && $("#nlCopy").checked && L;
      const base = copy ? { races: L.races, rounds: (L.rounds || []).map(() => ({ track: "", date: "" })), scale: L.scale, d2: L.d2, bestOf: L.bestOf || 0, carBonus: L.carBonus || null, stStyle: L.stStyle || "", logo: L.logo || "" } : CORE.cslTemplate();
      const ref = S.db.collection("leagues").doc();
      const ok = await write(() => ref.set({ ...base, name }), "Ligaen er opprettet.");
      if (ok) { S.leagues = await loadVisibleLeagues(); S.newLeague = false; S.tab = "setup"; selectLeague(ref.id); }
    }
    if (f.dataset.form === "hallMerge") {
      const from = $("#hmFrom").value.trim(), to = $("#hmTo").value.trim();
      if (!HALL.namesOf(hallAll()).has(CORE.norm(from))) return toast("Fant ikke navnet «" + from + "» i historikken.", "err");
      if (CORE.norm(hallName(from)) === CORE.norm(hallName(to))) return toast("Navnene telles allerede sammen.", "err");
      await setAlias(from, to, "Navnene telles nå sammen."); return;
    }
    if (f.dataset.form === "addDrv") {
      const name = $("#adName").value.trim(); if (!name) return;
      if (driverMap().has(CORE.norm(name))) return toast("Føreren finnes allerede.", "err");
      const L = league();
      const ok = await write(() => S.db.collection("leagues/" + L.id + "/drivers").doc().set({ name, num: $("#adNum").value.trim(), div: +$("#adDiv").value, cust: null }), "Føreren er lagt til.");
      if (ok) { $("#adName").value = ""; $("#adNum").value = ""; }
    }
  });
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.inp === "q") { S.q = t.value; const pos = t.selectionStart; render(); const n = $("#q"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} } }
    if (t.dataset.dr && t.type !== "checkbox") setDraft(t.dataset.dr, t.type === "number" ? +t.value : t.value);
  });
  document.addEventListener("change", async (e) => {
    const t = e.target, c = t.dataset.chg, L = league();
    if (t.dataset.dr === "active") { S.draft.hidden = !t.checked; render(); return; }
    if (t.dataset.dr === "test") { S.draft.test = t.checked; render(); return; }
    if (t.dataset.dr && t.type === "checkbox") { setDraft(t.dataset.dr, t.checked); render(); return; }
    if (t.dataset.dr === "theme") { setDraft("theme", t.value); render(); return; }
    if (t.dataset.dr === "carBonus.per") { setDraft(t.dataset.dr, t.value); render(); return; }
    if (/^(raceday\.|rounds\.\d+\.start$)/.test(t.dataset.dr || "")) { setDraft(t.dataset.dr, t.value); render(); return; }
    if (!c) return;
    if (c === "league") { selectLeague(t.value); return; }
    if (c === "raceSel") { S.sel = t.value; S.confirm = null; render(); return; }
    if (c.startsWith("pf.")) { S.pv.f[c.slice(3)] = t.value; render(); return; }
    if (c === "vidFile") {
      const o = vidForm(), file = t.files && t.files[0]; if (!o || !file) return;
      if (!DATA.videoExt(file)) { t.value = ""; return toast("Filen må være MP4, MOV eller WebM. Replayfiler fra iRacing kan ikke spilles av.", "err"); }
      if (file.size > VID_MB * 1048576) { t.value = ""; return toast("Videoen er " + mb(file.size) + ". Grensen er " + VID_MB + " MB. Klipp den kortere, eller bruk en lenke.", "err"); }
      const i = +t.dataset.i; vidEdit((v) => { v[i].file = file; v[i].up = ""; }); return;
    }
    if (c === "pform.league") {
      const keep = { ...(S.pf || {}), chosen: true, rid: "", by: "", byNum: "", against: "", againstNum: "", kind: "", ags: [] };
      if (t.value !== S.lid) await selectLeague(t.value);
      S.tab = "protests"; S.pv.mode = "new"; S.pf = keep; render(); return;
    }
    if (c === "pform.multi" && S.pf) { S.pf.multi = t.checked; if (t.checked && S.pf.against && !S.pf.ags.includes(S.pf.against)) S.pf.ags = [S.pf.against]; render(); return; }
    if (c === "pform.ag" && S.pf) { const id = t.dataset.id; S.pf.ags = (S.pf.ags || []).filter((x) => x !== id).concat(t.checked ? [id] : []); render(); return; }
    if (c.startsWith("pform.") && S.pf) {
      const k = c.slice(6); S.pf[k] = t.value;
      if (k === "by" || k === "against") { const d = raceDrivers(S.pf.rid).find((x) => x.id === t.value); S.pf[k + "Num"] = d ? d.num : ""; }
      if (["rid", "by", "against"].includes(k)) render();
      return;
    }
    if (c === "reply.driver" && S.reply) { keepReply(); render(); return; }
    if (c === "staffName") { const ok = await write(() => DATA.setStaffName(t.dataset.tbl, t.dataset.email, t.value), "Navnet er lagret."); if (ok) { S.staff = null; if (S.canSteward) S.staff = await DATA.staffNames().catch(() => new Map()); } return; }
    if (c === "dec.who" && S.dec) { const id = t.dataset.id; S.dec.drivers = S.dec.drivers.filter((x) => x !== id).concat(t.checked ? [id] : []); render(); return; }
    if (c === "dec.add" && S.dec) { if (t.value && !S.dec.drivers.includes(t.value)) S.dec.drivers.push(t.value); render(); return; }
    if (c === "dec.per" && S.dec) {
      const D = S.dec, p = (S.protests || []).find((x) => x.id === D.id);
      D.per = t.checked;
      if (D.per && p) { const each = { ...(D.each || {}) }; decWho(p, D).forEach((id) => { if (!each[id]) each[id] = eachOf({ ...D, each: null }, id); }); D.each = each; }
      render(); return;
    }
    if (c.startsWith("decEach.") && S.dec) { const id = t.dataset.id; S.dec.each = { ...(S.dec.each || {}), [id]: { ...eachOf(S.dec, id), [c.slice(8)]: t.value } }; render(); return; }
    if (c.startsWith("dec.") && S.dec) {
      const k = c.slice(4); S.dec[k] = t.type === "checkbox" ? t.checked : t.value;
      if (["driver", "ptsV", "timeV", "apply", "ruleSel"].includes(k)) render();
      return;
    }
    if (c === "impRound") { S.imp.round = +t.value; render(); }
    if (c === "impRace") { S.imp.race = t.value; const L = league(), i = L ? sessForRace(L, S.imp) : -1; if (i >= 0) S.imp.sess = i; render(); }
    if (c === "impSess") { S.imp.sess = +t.value; const L = league(), k = L ? raceForSess(L, S.imp) : null; if (k) S.imp.race = k; render(); }
    if (c === "hedFiles") { hedFiles([...t.files]); return; }
    if (c === "hed" && S.hed) {
      const p = t.dataset.f.split("."); let o = S.hed; for (let i = 0; i < p.length - 1; i++) o = o[p[i]];
      o[p[p.length - 1]] = t.value.trim(); if (p[0] === "podium") S.hed.manual = true; return;
    }
    if (c === "hedCls") { const D = S.hed; D.cls = t.value; D.races.forEach((r) => { if (r.rows) r.p = HALL.top3(r.rows, D.cls, hallName); }); D.manual = false; hedFinal(); render(); return; }
    if (c === "hallTop") { store.set("csl-halltop", t.value); return; }
    if (c === "hallFlag") { const flags = { ...(S.hallCfg.flags || {}) }; if (t.value) flags[t.dataset.key] = t.value; else delete flags[t.dataset.key]; await saveHallCfg({ flags }, "Landet er lagret."); return; }
    if (c === "hallPublic") { const on = t.checked; await saveHallCfg({ public: on }, on ? "Hall of Fame er nå synlig for alle." : "Hall of Fame er skjult for andre enn arrangører."); return; }
    if (c === "file" && t.files[0]) readFile(t.files[0]);
    if (c === "raceTime") {
      const v = t.value.trim(); const sec = v ? CORE.secs(v) : null;
      if (v && !(sec > 0)) { toast("Skriv tiden som mm:ss.000, for eksempel 20:20.571.", "err"); return; }
      await write(() => S.db.doc("leagues/" + L.id + "/results/" + S.sel).update({ raceTime: sec, raceTimeSrc: sec ? "manuell" : "" }), sec ? "Løpstiden er lagret." : "Løpstiden er fjernet.");
    }
    if (c === "half") await write(() => S.db.doc("leagues/" + L.id + "/results/" + S.sel).update({ half: t.checked }));
    if (c === "club") {
      const clubs = { ...(L.clubs || {}) }, v = t.value.trim();
      if (v) clubs[t.dataset.key] = v; else delete clubs[t.dataset.key];
      await write(() => S.db.doc("leagues/" + L.id).update({ clubs }));
      return;
    }
    if (c === "drvMiss") { S.drvMiss = t.checked; render(); return; }
    if (c === "dcId") {
      const v = t.value.trim(), key = t.dataset.key;
      if (v && !/^\d{17,20}$/.test(v)) { toast("Discord-ID er et tall med 17–20 sifre, ikke brukernavnet.", "err"); return; }
      if (await write(() => DATA.setDiscordId(key, v), v ? "Discord-ID er lagret." : "Discord-ID er fjernet.")) { if (v) S.dIds.set(key, v); else S.dIds.delete(key); if (S.drvAll) softRender(); }
      return;
    }
    if (c === "drv") {
      const f = t.dataset.f; let v = t.value.trim();
      if (f === "div") v = +v;
      if (f === "name" && !v) { render(); return; }
      const old = S.drivers.find((x) => x.id === t.dataset.id), oldKey = old ? CORE.norm(old.name) : "";
      const ok = await write(() => S.db.doc("leagues/" + L.id + "/drivers/" + t.dataset.id).update({ [f]: v }));
      // Discord-ID-en følger navnet: ta den med når navnet rettes
      if (ok && f === "name" && S.dIds instanceof Map && S.dIds.get(oldKey) && !S.dIds.get(CORE.norm(v))) {
        const id = S.dIds.get(oldKey);
        if (await write(() => DATA.setDiscordId(CORE.norm(v), id))) { S.dIds.set(CORE.norm(v), id); softRender(); }
      }
    }
    if (c === "nRounds") {
      const n = Math.max(1, Math.min(30, parseInt(t.value, 10) || 1)); const D = S.draft;
      while (D.rounds.length < n) D.rounds.push({ track: "", date: "", end: "" });
      D.rounds.length = n; render();
    }
    if (c === "logo" && t.files[0]) {
      const img = new Image(); const url = URL.createObjectURL(t.files[0]);
      img.onload = () => {
        const max = 220, k = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement("canvas"); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        S.draft.logo = cv.toDataURL("image/png"); URL.revokeObjectURL(url); render();
      };
      img.onerror = () => toast("Bildet kunne ikke leses.", "err");
      img.src = url;
    }
  });

  init();
})();
