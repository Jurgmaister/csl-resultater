/* Hall of Fame og Race podiums – ren logikk uten DOM. Kan testes i Node (module.exports).
   En «serie» er { name, car, start_m, end_m, podium: [1., 2., 3.], races: [{ l, t, p: [1., 2., 3.] }] }.
   Avsluttede sesonger ligger i hall_series. Ligaer som pågår, lages med liveSeries() fra resultatene. */
const HALL = ((CORE) => {
  const norm = CORE.norm;
  const FROM = { "ø": ["o", "oe"], "ö": ["o", "oe"], "å": ["a", "aa"], "ä": ["a", "ae"], "æ": ["ae", "ae"], "ü": ["u", "ue"] };

  /** Nøkler for «samme navn skrevet ulikt»: iRacing skriver ø som o eller oe, å som a eller aa, og setter tall bak like navn. */
  function foldKeys(name) {
    const s = norm(name).replace(/\d+$/, "").trim();
    const f = (i) => s.replace(/[øöåäæü]/g, (c) => FROM[c][i]).normalize("NFD").replace(/[^a-z]/g, "");
    return [...new Set([f(0), f(1)])].filter(Boolean);
  }

  /** Gir en funksjon navn → navnet føreren telles under (aliases = { norm(navn): navn }). */
  function resolver(aliases) {
    const al = aliases || {};
    return (name) => {
      let n = String(name || "").trim();
      for (let i = 0; i < 5; i++) { const to = al[norm(n)]; if (!to || norm(to) === norm(n)) return to || n; n = to; }
      return n;
    };
  }
  const real = (n) => { const t = String(n || "").trim(); return t && t !== "-" ? t : ""; };

  /** Teller 1., 2. og 3. plasser. what: "podium" (sammenlagt) eller "races" (enkeltløp).
      Flest seire først, så 2. og 3. plasser. Helt like deler plass. */
  function count(series, resolve, what) {
    const m = new Map();
    const add = (p) => (p || []).slice(0, 3).forEach((n, i) => {
      if (!real(n)) return;
      const name = resolve(n), k = norm(name);
      if (!m.has(k)) m.set(k, { key: k, name, v: [0, 0, 0], tot: 0 });
      const r = m.get(k); r.v[i]++; r.tot++;
    });
    (series || []).forEach((s) => (what === "podium" ? add(s.podium) : (s.races || []).forEach((r) => add(r.p))));
    const cmp = (a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1] || b.v[2] - a.v[2];
    const rows = [...m.values()].sort((a, b) => cmp(a, b) || a.name.localeCompare(b.name, "nb"));
    rows.forEach((r, i) => (r.pos = i && !cmp(rows[i - 1], r) ? rows[i - 1].pos : i + 1));
    return rows;
  }

  /** Det føreren har vunnet, nyeste først: sammenlagt [{ s, place }], eller per serie [{ s, v: [1., 2., 3.] }]. */
  function details(series, resolve, what, key) {
    const out = [], is = (n) => real(n) && norm(resolve(n)) === key;
    (series || []).forEach((s) => {
      if (what === "podium") { (s.podium || []).slice(0, 3).forEach((n, i) => { if (is(n)) out.push({ s, place: i + 1 }); }); return; }
      const v = [0, 0, 0];
      (s.races || []).forEach((r) => (r.p || []).slice(0, 3).forEach((n, i) => { if (is(n)) v[i]++; }));
      if (v[0] + v[1] + v[2]) out.push({ s, v });
    });
    return out;
  }

  /** Alle navn som er brukt, med antall pallplasser: Map(norm → { name, n }). */
  function namesOf(series) {
    const m = new Map();
    const add = (n) => { if (!real(n)) return; const k = norm(n), r = m.get(k) || { name: String(n).trim(), n: 0 }; r.n++; m.set(k, r); };
    (series || []).forEach((s) => { (s.podium || []).forEach(add); (s.races || []).forEach((r) => (r.p || []).forEach(add)); });
    return m;
  }

  /** Navn som ligner så mye at det trolig er samme fører: [{ from, to }]. «to» er det mest brukte navnet uten tall bak.
      Par som allerede er besvart (står i aliases) kommer ikke med. */
  function suggest(series, aliases) {
    const al = aliases || {}, res = resolver(al), names = namesOf(series), by = new Map(), out = [], seen = new Set();
    names.forEach((x) => foldKeys(x.name).forEach((f) => { if (!by.has(f)) by.set(f, []); by.get(f).push(x); }));
    const score = (x) => (/\d$/.test(x.name) ? 0 : 1e6) + x.n;
    by.forEach((list) => {
      if (list.length < 2) return;
      const s = [...list].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name)), to = s[0];
      s.slice(1).forEach((x) => {
        const k = norm(x.name);
        if (al[k] || seen.has(k) || norm(res(x.name)) === norm(res(to.name))) return;
        seen.add(k); out.push({ from: x.name, to: res(to.name) });
      });
    });
    return out;
  }

  const month = (d) => { const t = String(d || ""); const m = /^(\d{4})-(\d{2})/.exec(t); if (m) return m[1] + "-" + m[2]; const x = new Date(t); return t && isFinite(x) ? x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") : ""; };

  /** Serie fra en liga på siden, med straffer fra protestsaker regnet med. final = pallen slik standings er nå. */
  function liveSeries(L, results, drivers, protests) {
    const dm = new Map((drivers || []).map((d) => [norm(d.name), d])), byId = new Map((drivers || []).map((d) => [d.id, d.name]));
    const pens = CORE.protestPens(protests || [], (id) => byId.get(id) || "");
    const keys = CORE.raceKeys(L), races = [], clubs = {};
    keys.forEach((k) => {
      const res = results[k.id]; if (!res) return;
      const lab = ((L.races || []).find((x) => x.key === k.race) || {}).label || k.label || "";
      const top = CORE.computeRace(res, L, dm, pens[k.id]).filter((r) => !r.dq).slice(0, 3);
      (res.rows || []).forEach((r) => { if (r.club) clubs[norm(r.name)] = r.club; });
      races.push({ l: ("R" + k.round + " " + ((L.races || []).length > 1 ? lab : "")).trim(), t: k.track, p: [0, 1, 2].map((i) => (top[i] ? (dm.get(top[i].key) || top[i]).name : "")) });
    });
    const st = CORE.computeStandings(L, results, drivers || [], "all", pens).rows;
    const dates = (L.rounds || []).map((r) => month(r.date)).filter(Boolean).sort();
    return { live: true, leagueId: L.id, name: L.name, car: "", start_m: dates[0] || "", end_m: dates[dates.length - 1] || "", podium: [], races, clubs,
      total: keys.length, done: races.length, open: (protests || []).filter((p) => ["submitted", "review", "appealed"].includes(p.status)).length,
      final: [0, 1, 2].map((i) => (st[i] ? st[i].name : "")) };
  }

  /** Løp fra opplastede filer [{ file, parsed }] i kjørerekkefølge: [{ id, l, t, date, rows }]. Heat og Feature på samme bane blir én runde. */
  function racesFromFiles(files) {
    const list = [];
    files.forEach(({ file, parsed }) => {
      const sess = parsed.sessions && parsed.sessions.length ? parsed.sessions : [parsed];
      sess.forEach((s, si) => {
        // Filnavnet først: poengsystemet i filen sier ofte «Heat» også for Feature
        const find = (x) => /(heat|feature|sprint)\s*_?(\d?)/i.exec(x || "");
        const m = sess.length > 1 ? find(s.name || s.kind) : find(file) || find(s.kind);
        const kind = m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + (m[2] ? " " + m[2] : "") : sess.length > 1 ? s.name || "" : "";
        const t = Date.parse(s.date || parsed.date || "");
        const base = norm(String(file || "").replace(/\.[a-z]+$/i, "").replace(/(heat|feature|sprint)[\s_]*\d*/gi, "").replace(/[_\s-]+/g, " "));
        list.push({ t: s.track || parsed.track || "", date: s.date || parsed.date || "", at: isFinite(t) ? t : null, kind, si, base, ord: /feature/i.test(kind) ? 1 : 0, rows: s.rows || [], file: file || "" });
      });
    });
    const plain = (t) => norm(t).replace(/[^a-z0-9æøåäöü]/g, "");
    // Runde = samme dag (når filene har dato), ellers samme bane eller filnavn
    list.forEach((x) => (x.grp = x.at != null ? new Date(x.at).toISOString().slice(0, 10) + "|" + plain(x.t) : "f|" + (plain(x.t) || x.base)));
    const first = new Map();
    list.forEach((x) => { const v = x.at == null ? null : x.at; if (!first.has(x.grp) || (v != null && v < first.get(x.grp))) first.set(x.grp, v); });
    const grps = [...first.keys()].sort((a, b) => { const x = first.get(a), y = first.get(b); if (x != null && y != null) return x - y; if (x != null) return -1; if (y != null) return 1; return a.localeCompare(b, "nb", { numeric: true }); });
    const seen = new Set(), out = [];
    grps.forEach((g) => list.filter((x) => x.grp === g).sort((a, b) => a.ord - b.ord || (a.at || 0) - (b.at || 0) || a.si - b.si || a.file.localeCompare(b.file, "nb", { numeric: true })).forEach((x) => {
      const id = g + "|" + x.rows.filter((r) => r.pos <= 10).map((r) => r.pos + norm(r.name)).sort().join(",");
      if (seen.has(id)) return; // samme fil lagt inn to ganger
      seen.add(id); out.push({ id, grp: g, kind: x.kind, t: x.t, date: x.date, rows: x.rows });
    }));
    return out;
  }
  /** Rundenummer og navn på løpene etter rekkefølgen («R1 Heat»). */
  function labelRaces(races) {
    let n = 0, last = null;
    races.forEach((r) => { if (r.grp !== last) { n++; last = r.grp; } r.l = ("R" + n + " " + (r.kind || "")).trim(); });
    return races;
  }
  /** Bilklasser i filene: [{ id, name, n }], bare når det er flere enn én. */
  function classesOf(races) {
    const m = new Map();
    races.forEach((r) => (r.rows || []).forEach((x) => { if (x.cls == null) return; const c = m.get(x.cls) || { id: x.cls, n: 0, cars: new Map() }; c.n++; c.cars.set(x.car, (c.cars.get(x.car) || 0) + 1); m.set(x.cls, c); }));
    if ([...m.keys()].every((k) => k === 1 || k === 2)) return []; // 1 og 2 er divisjoner, ikke bilklasser
    return m.size < 2 ? [] : [...m.values()].map((c) => ({ id: c.id, n: c.n, name: [...c.cars].sort((a, b) => b[1] - a[1])[0][0] || "Klasse " + c.id }));
  }
  const inClass = (rows, cls) => (rows || []).filter((x) => !cls || String(x.cls) === String(cls));
  /** Pallen i ett løp fra filen. */
  function top3(rows, cls, resolve) {
    const t = inClass(rows, cls).filter((r) => !r.dq).sort((a, b) => a.pos - b.pos);
    return [0, 1, 2].map((i) => (t[i] ? resolve(t[i].name) : ""));
  }
  /** Forslag til sammenlagt fra filene, med standard CSL-poeng i hvert løp: [{ name, total }]. */
  function finalFrom(races, cls, resolve) {
    const withRows = races.filter((r) => r.rows && r.rows.length); if (!withRows.length) return [];
    const L = { races: [{ key: "X", label: "" }], rounds: withRows.map(() => ({})), scale: CORE.defaultScale() }, res = {};
    withRows.forEach((r, i) => (res["r" + (i + 1) + "-X"] = { rows: inClass(r.rows, cls).map((x) => ({ ...x, cls: null, name: resolve(x.name) })) }));
    return CORE.computeStandings(L, res, [], "all", {}).rows.map((r) => ({ name: r.name, total: r.total }));
  }

  /* Flagg: iRacing-navnet på landet → kode */
  const COUNTRY = { norway: "no", sweden: "se", denmark: "dk", finland: "fi", iceland: "is", germany: "de", netherlands: "nl", belgium: "be", france: "fr", italy: "it", ireland: "ie",
    poland: "pl", estonia: "ee", latvia: "lv", lithuania: "lt", austria: "at", spain: "es", "united kingdom": "gb", england: "gb" };
  const NATIONS = { no: "Norge", se: "Sverige", dk: "Danmark", fi: "Finland", is: "Island", at: "Østerrike", be: "Belgia", de: "Tyskland", ee: "Estland", es: "Spania", fr: "Frankrike", gb: "Storbritannia", ie: "Irland", it: "Italia", lt: "Litauen", lv: "Latvia", nl: "Nederland", pl: "Polen" };
  const codeOf = (country) => COUNTRY[norm(country)] || "";
  const CROSS = { no: ["#ba0c2f", "#fff", "#00205b"], se: ["#006aa7", "#fecc00"], dk: ["#c8102e", "#fff"], fi: ["#fff", "#003580"], is: ["#02529c", "#fff", "#dc1e35"] };
  const H = { de: ["#000", "#d00", "#ffce00"], nl: ["#ae1c28", "#fff", "#21468b"], pl: ["#fff", "#dc143c"], ee: ["#0072ce", "#000", "#fff"], lt: ["#fdb913", "#006a44", "#c1272d"], at: ["#ed2939", "#fff", "#ed2939"], lv: ["#9e3039", "#9e3039", "#fff", "#9e3039", "#9e3039"], es: ["#aa151b", "#f1bf00", "#f1bf00", "#aa151b"] };
  const V = { be: ["#000", "#fae042", "#ed2939"], fr: ["#0055a4", "#fff", "#ef4135"], it: ["#009246", "#fff", "#ce2b37"], ie: ["#169b62", "#fff", "#ff883e"] };
  /** Flagget som SVG (22 × 16), "" når landet er ukjent. */
  function flagSvg(code) {
    let b = "";
    if (CROSS[code]) { const [bg, c, i] = CROSS[code]; b = `<rect width="22" height="16" fill="${bg}"/><path d="M8 0V16M0 8H22" stroke="${c}" stroke-width="${i ? 4 : 3}"/>` + (i ? `<path d="M8 0V16M0 8H22" stroke="${i}" stroke-width="2"/>` : ""); }
    else if (H[code]) b = H[code].map((c, i, a) => `<rect y="${(16 / a.length) * i}" width="22" height="${16 / a.length + 0.1}" fill="${c}"/>`).join("");
    else if (V[code]) b = V[code].map((c, i, a) => `<rect x="${(22 / a.length) * i}" width="${22 / a.length + 0.1}" height="16" fill="${c}"/>`).join("");
    else if (code === "gb") b = `<rect width="22" height="16" fill="#012169"/><path d="M0 0L22 16M22 0L0 16" stroke="#fff" stroke-width="3"/><path d="M0 0L22 16M22 0L0 16" stroke="#c8102e" stroke-width="1"/><path d="M11 0V16M0 8H22" stroke="#fff" stroke-width="5"/><path d="M11 0V16M0 8H22" stroke="#c8102e" stroke-width="3"/>`;
    return b ? `<svg xmlns="http://www.w3.org/2000/svg" class="fl" width="22" height="16" viewBox="0 0 22 16">${b}</svg>` : "";
  }

  return { foldKeys, resolver, count, details, namesOf, suggest, month, liveSeries, racesFromFiles, labelRaces, classesOf, top3, finalFrom, codeOf, NATIONS, flagSvg };
})(typeof CORE !== "undefined" ? CORE : require("./core.js"));
if (typeof module !== "undefined") module.exports = HALL;
