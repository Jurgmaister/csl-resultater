/* Datalag mot Supabase. Gir samme doc()/collection()-grensesnitt som appen ble skrevet mot,
   slik at stiene "leagues/{id}", "leagues/{id}/drivers/{id}" og "leagues/{id}/results/{rid}" virker som før. */
const DATA = (() => {
  let sb = null, onWrite = () => {}, cache = { leagues: () => [], results: () => ({}) };

  function err(e) {
    if (!e) return;
    const rls = e.code === "42501" || /row-level security|permission denied/i.test(e.message || "");
    const out = new Error(rls ? "Du har ikke tilgang til å endre dette." : e.message || "Ukjent feil");
    out.code = rls ? "invalid_argument" : e.code || "unavailable";
    throw out;
  }
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); }));

  const LEAGUE_COLS = ["name"];
  function splitLeague(d) { const { name, createdAt, id, ...config } = d; return { name, config }; }

  function ref(path) {
    const p = path.split("/");
    const id = p[p.length - 1];
    if (p.length === 2 && p[0] === "leagues") return {
      id,
      async set(d) { const { name, config } = splitLeague(d); const { error } = await sb.from("leagues").upsert({ id, name, config }); err(error); onWrite("leagues"); },
      async update(patch) {
        const cur = cache.leagues().find((l) => l.id === id) || {};
        const merged = { ...cur, ...patch };
        const { name, config } = splitLeague(merged);
        const { error } = await sb.from("leagues").update({ name, config }).eq("id", id); err(error); onWrite("leagues");
      },
      async delete() { const { error } = await sb.from("leagues").delete().eq("id", id); err(error); onWrite("leagues"); },
    };
    if (p.length === 4 && p[2] === "drivers") {
      const lid = p[1];
      return {
        id,
        async set(d) { const { error } = await sb.from("drivers").upsert({ id, league_id: lid, name: d.name, num: d.num || "", div: d.div || 1, cust: d.cust || null }); err(error); onWrite("drivers"); },
        async update(patch) { const { error } = await sb.from("drivers").update(patch).eq("id", id); err(error); onWrite("drivers"); },
        async delete() { const { error } = await sb.from("drivers").delete().eq("id", id); err(error); onWrite("drivers"); },
      };
    }
    if (p.length === 4 && p[2] === "results") {
      const lid = p[1];
      return {
        id,
        async set(d) { const { error } = await sb.from("results").upsert({ league_id: lid, rid: id, round: d.round, race: d.race, data: d }); err(error); onWrite("results"); },
        async update(patch) {
          const cur = { ...(cache.results()[id] || {}) }; delete cur.id;
          const next = { ...cur, ...patch };
          if (patch.pen) next.pen = { ...(cur.pen || {}), ...patch.pen };
          const { error } = await sb.from("results").update({ data: next, updated_at: new Date().toISOString() }).eq("league_id", lid).eq("rid", id); err(error); onWrite("results");
        },
        async delete() { const { error } = await sb.from("results").delete().eq("league_id", lid).eq("rid", id); err(error); onWrite("results"); },
      };
    }
    throw new Error("Ukjent sti: " + path);
  }

  const db = {
    doc: ref,
    collection: (path) => ({ doc: (id) => ref(path + "/" + (id || uuid())) }),
  };

  async function loadLeagues() {
    const { data, error } = await sb.from("leagues").select("id,name,config,created_at").order("created_at");
    err(error);
    return (data || []).map((r) => ({ ...(r.config || {}), id: r.id, name: r.name, createdAt: r.created_at }));
  }
  async function loadDrivers(lid) {
    const { data, error } = await sb.from("drivers").select("id,name,num,div,cust").eq("league_id", lid).order("name");
    err(error);
    return data || [];
  }
  /** Alle førere i alle ligaer (førerdatabasen). Hentes sidevis, fordi Supabase gir høyst 1000 rader om gangen. */
  async function loadAllDrivers() {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("drivers").select("id,name,league_id").order("id").range(from, from + 999);
      err(error); out.push(...(data || []));
      if (!data || data.length < 1000) return out;
    }
  }
  async function loadResults(lid) {
    const { data, error } = await sb.from("results").select("rid,data").eq("league_id", lid);
    err(error);
    const out = {}; (data || []).forEach((r) => (out[r.rid] = { ...CORE.fixGaps(r.data), id: r.rid })); return out;
  }
  async function isAdmin() { const { data, error } = await sb.rpc("is_admin"); if (error) return false; return !!data; }
  async function listAdmins() { const { data, error } = await sb.from("admins").select("*").order("added_at"); err(error); return data || []; }
  async function addAdmin(email, name) { const row = { email: email.trim().toLowerCase() }; if (name) row.name = name.trim(); const { error } = await sb.from("admins").insert(row); err(error); }
  /** Navn på arrangør eller steward (tbl = "admins" eller "stewards"). */
  async function setStaffName(tbl, email, name) { const { error } = await sb.from(tbl).update({ name: (name || "").trim() }).eq("email", email); err(error); }
  /** Bruker-ID → navn for arrangører og stewards (bare for stewards). Tom hvis funksjonen ikke finnes ennå. */
  async function staffNames() { const { data, error } = await sb.rpc("staff_names"); if (error) return new Map(); return new Map((data || []).map((r) => [r.user_id, r.name])); }
  async function removeAdmin(email) { const { error } = await sb.from("admins").delete().eq("email", email); err(error); }

  /* ---- protester ---- */
  const missing = (e) => e && (e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202" || /does not exist|schema cache/i.test(e.message || ""));
  async function loadProtests(lid) {
    const { data, error } = await sb.from("protests").select("*").eq("league_id", lid).order("no");
    if (missing(error)) return null; // protestsystemet er ikke satt opp i databasen ennå
    err(error); return data || [];
  }
  async function loadEvents(lid) {
    const { data, error } = await sb.from("protest_events").select("*").eq("league_id", lid).order("at");
    if (missing(error)) return [];
    err(error); return data || [];
  }
  async function isSteward() { const { data, error } = await sb.rpc("is_steward"); if (error) return false; return !!data; }
  async function quota(lid, round, driverId) {
    const { data, error } = await sb.rpc("protest_quota", { p_league: lid, p_round: round, p_driver: driverId }); err(error); return data;
  }
  async function fileProtest(lid, f) {
    const { data, error } = await sb.rpc("file_protest", { p_league: lid, p_round: f.round, p_race: f.race, p_by: f.by, p_by_num: f.byNum || "",
      p_against: f.against, p_against_num: f.againstNum || "", p_kind: f.kind, p_lap: f.lap, p_replay: f.replay, p_place: f.place || "",
      p_descr: f.descr, p_video: f.video, ...(f.more && f.more.length ? { p_more: f.more } : {}) });
    err(error); onWrite("protests"); return data;
  }
  /** Protest fra Race Control (innlogget arrangør eller steward): skrives rett i tabellen, uten kvote og frist. */
  async function stewardProtest(lid, f) {
    for (let i = 0; i < 3; i++) {
      const { data: last, error: e1 } = await sb.from("protests").select("no").eq("league_id", lid).order("no", { ascending: false }).limit(1);
      err(e1);
      const no = ((last && last[0] && last[0].no) || 0) + 1;
      const row = { league_id: lid, no, round: f.round, race: f.race, by_driver: null, by_name: f.by, by_num: "", against_driver: f.against,
        against_name: f.againstName || "", against_num: f.againstNum || "", kind: f.kind || "", lap: f.lap, replay: f.replay || "", place: "",
        descr: f.descr, video: f.video || "" };
      if (f.more && f.more.length) row.against_more = f.more;
      const { data, error } = await sb.from("protests").insert(row).select("id").single();
      if (error && error.code === "23505") continue; // saksnummeret ble tatt i mellomtiden
      err(error);
      await addEvents([{ protest_id: data.id, league_id: lid, kind: "submitted", author: f.by, round: f.round, text: f.descr, video: f.video || "" }]);
      return no;
    }
    throw new Error("Fikk ikke laget saksnummer. Prøv igjen.");
  }
  async function protestReply(pid, driverId, kind, text, video) {
    const { error } = await sb.rpc("protest_reply", { p_protest: pid, p_driver: driverId, p_kind: kind, p_text: text, p_video: video || "" }); err(error); onWrite("protests");
  }
  /* ---- opplastet video (supabase/video.sql) ---- */
  const VBUCKET = "protest-video", VTYPES = { mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mov: "video/quicktime" };
  /** Filtypen som «mp4», «webm» eller «mov», "" hvis filen ikke kan lastes opp. */
  const videoExt = (file) => { const m = String(file.name || "").toLowerCase().match(/\.([a-z0-9]+)$/); const e = m && VTYPES[m[1]] ? m[1] : ""; return e === "m4v" ? "mp4" : e; };
  /** Kan det lastes opp video i ligaen? false også når video.sql ikke er kjørt. */
  async function videoOk(lid) { const { data, error } = await sb.rpc("protest_upload_ok", { p_league: lid }); return !error && data === true; }
  /** Hvor mange videoer hver innsending kan ha. 1 når flere-videoer.sql ikke er kjørt. */
  async function videoMax() { const { data, error } = await sb.rpc("protest_video_max"); return !error && +data > 1 ? +data : 1; }
  /** Laster opp i deler på 6 MB med nye forsøk hvis nettet faller ut. Gir { promise → adresse, abort }. */
  function uploadVideo(tus, base, key, lid, file, onPct) {
    let up = null, stop = null, aborted = false;
    const promise = (async () => {
      const ext = videoExt(file), name = lid + "/" + uuid() + "." + ext;
      const { data } = await sb.auth.getSession();
      if (aborted) throw Object.assign(new Error("avbrutt"), { aborted: true });
      await new Promise((res, rej) => {
        stop = () => rej(Object.assign(new Error("avbrutt"), { aborted: true }));
        up = new tus.Upload(file, {
          endpoint: base + "/storage/v1/upload/resumable", retryDelays: [0, 2000, 5000, 10000], chunkSize: 6 * 1024 * 1024,
          headers: { apikey: key, authorization: "Bearer " + ((data && data.session && data.session.access_token) || key), "x-upsert": "false" },
          uploadDataDuringCreation: true, storeFingerprintForResuming: false,
          metadata: { bucketName: VBUCKET, objectName: name, contentType: VTYPES[ext], cacheControl: "31536000" },
          onProgress: (a, b) => onPct(b ? Math.floor((a / b) * 100) : 0), onSuccess: res,
          onError: (e) => {
            const st = e && e.originalResponse && e.originalResponse.getStatus();
            rej(new Error(st === 413 ? "Videoen er for stor. Grensen er 50 MB." : st === 400 || st === 401 || st === 403 ? "Videoen ble ikke tatt imot. Bruk en lenke i stedet." : "Fikk ikke lastet opp videoen. Sjekk nettforbindelsen og prøv igjen."));
          },
        });
        up.start();
      });
      return sb.storage.from(VBUCKET).getPublicUrl(name).data.publicUrl;
    })();
    return { promise, abort: () => { aborted = true; if (up) up.abort(true).catch(() => {}); if (stop) stop(); } };
  }
  /** Filnavnet i bøtten for en opplastet video, "" for andre lenker. */
  const videoName = (url) => { const m = String(url || "").match(/\/storage\/v1\/object\/public\/protest-video\/([0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:mp4|webm|mov))$/); return m ? m[1] : ""; };
  /** Lenkene i feltet video: én per linje. */
  const videoList = (v) => String(v || "").split("\n").map((x) => x.trim()).filter(Boolean);
  /** Alle opplastede videoer (bare arrangører). null hvis video.sql ikke er kjørt. */
  async function listVideos() { const { data, error } = await sb.rpc("protest_videos"); if (missing(error)) return null; err(error); return data || []; }
  /** Sletter filene. Saker som viste dem, får «slettet» i stedet for lenken. */
  async function deleteVideos(names) {
    for (let i = 0; i < names.length; i += 100) {
      const part = names.slice(i, i + 100);
      const { data, error } = await sb.storage.from(VBUCKET).remove(part); if (error) throw new Error(error.message);
      if (!data || !data.length) throw new Error("Videoen ble ikke slettet.");
      const gone = new Set(part);
      for (const t of ["protests", "protest_events"]) {
        for (let from = 0; ; from += 1000) {
          const { data: rows, error: e1 } = await sb.from(t).select("id,video").like("video", "%/protest-video/%").order("id").range(from, from + 999); err(e1);
          const upd = (rows || []).map((r) => ({ id: r.id, old: r.video, video: videoList(r.video).map((u) => (gone.has(videoName(u)) ? "slettet" : u)).join("\n") })).filter((r) => r.video !== r.old);
          for (const r of upd) { const { error: e } = await sb.from(t).update({ video: r.video }).eq("id", r.id); err(e); }
          if (!rows || rows.length < 1000) break;
          if (upd.length) from = -1000; // rader uten flere opplastede videoer faller ut av søket: begynn forfra
        }
      }
    }
    onWrite("protests");
  }
  async function deleteProtest(id) { const { error } = await sb.from("protests").delete().eq("id", id); err(error); onWrite("protests"); }
  async function updateProtest(id, patch) {
    const { error } = await sb.from("protests").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id); err(error); onWrite("protests");
  }
  async function addEvents(list) {
    // Flere rader i samme insert: Supabase setter manglende felt til null i stedet for standardverdien
    const rows = list.map((e) => ({ by_driver: null, token: 0, text: "", video: "", private: false, ...e }));
    const { error } = await sb.from("protest_events").insert(rows); err(error); onWrite("protests"); }
  async function listStewards() { const { data, error } = await sb.from("stewards").select("*").order("added_at"); if (missing(error)) return []; err(error); return data || []; }
  async function addSteward(email, name) { const row = { email: email.trim().toLowerCase() }; if (name) row.name = name.trim(); const { error } = await sb.from("stewards").insert(row); err(error); }
  async function removeSteward(email) { const { error } = await sb.from("stewards").delete().eq("email", email); err(error); }

  /* ---- passord (arrangør) ---- */
  async function sendReset(email, redirectTo) {
    const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo });
    if (error) throw new Error(/rate|too many|security purposes/i.test(error.message || "") ? "Supabase sender bare noen få e-poster i timen. Vent litt, eller sett et midlertidig passord i stedet." : error.message);
  }
  /** Setter passord på en eksisterende konto. Lager kontoen først hvis den ikke finnes. Gir "set" eller "created". */
  async function setPassword(email, password, url, key) {
    const e = email.trim().toLowerCase();
    let { data, error } = await sb.rpc("admin_set_password", { p_email: e, p_password: password });
    if (missing(error)) throw new Error("Funksjonen for å sette passord finnes ikke i databasen ennå. Kjør supabase/passord.sql i Supabase.");
    err(error);
    if (data) return "set";
    // Ingen konto: lag den med en egen klient, slik at arrangøren ikke blir logget ut
    const r = await tmpClient(url, key).auth.signUp({ email: e, password });
    if (r.error) throw new Error(r.error.message);
    ({ data, error } = await sb.rpc("admin_set_password", { p_email: e, p_password: password })); // bekrefter e-posten
    err(error);
    return "created";
  }

  function tmpClient(url, key) {
    return window.supabase.createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "csl-tmp-signup" } });
  }
  /** Lager konto med passordet hvis e-posten ikke har en. Rører aldri en konto som finnes. Gir "created" eller "exists". */
  async function createAccount(email, password, url, key) {
    const e = email.trim().toLowerCase();
    const r = await tmpClient(url, key).auth.signUp({ email: e, password });
    if (r.error) { if (/already|registered|exists/i.test(r.error.message || "")) return "exists"; throw new Error(r.error.message); }
    const u = r.data && r.data.user;
    if (u && Array.isArray(u.identities) && u.identities.length === 0) return "exists"; // Supabase skjuler at kontoen finnes
    const { error } = await sb.rpc("admin_set_password", { p_email: e, p_password: password }); // bekrefter e-posten
    if (error && !missing(error)) err(error);
    return "created";
  }
  /** E-postene i listen som har en konto, som Set. null hvis funksjonen ikke finnes i databasen ennå. */
  async function accounts(emails) {
    const { data, error } = await sb.rpc("admin_accounts", { p_emails: emails.map((e) => e.trim().toLowerCase()) });
    if (missing(error)) return null;
    err(error); return new Set(data || []);
  }

  /* ---- Discord-varsler (bare arrangører, supabase/discord.sql) ---- */
  const hookTbl = (st) => (st ? "discord_steward_hooks" : "discord_hooks"); // st = stewardenes kanal
  /** Webhook-adressen til ligaen, "" uten webhook, null hvis tabellen ikke finnes i databasen ennå. */
  async function discordHook(lid, st) {
    const { data, error } = await sb.from(hookTbl(st)).select("url").eq("league_id", lid);
    if (missing(error)) return null;
    err(error); return (data && data[0] && data[0].url) || "";
  }
  async function setDiscordHook(lid, url, st) {
    const { error } = url ? await sb.from(hookTbl(st)).upsert({ league_id: lid, url, updated_at: new Date().toISOString() })
      : await sb.from(hookTbl(st)).delete().eq("league_id", lid);
    err(error);
  }
  /** Sender testmelding og venter på svaret fra Discord. Gir HTTP-status (204 = levert, 0 = ingen kontakt), null uten svar. */
  async function testDiscord(lid, st) {
    const { data: id, error } = await sb.rpc("discord_test", { p_league: lid, ...(st ? { p_steward: true } : {}) }); err(error);
    for (let i = 0; id && i < 8; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const { data, error: e2 } = await sb.rpc("discord_result", { p_id: id }); err(e2);
      if (data != null) return data;
    }
    return null;
  }
  /** Discord-ID per fører (nøkkel CORE.norm(navn), felles for alle ligaer) som Map. null hvis tabellen ikke finnes ennå. */
  async function discordIds() {
    const { data, error } = await sb.from("discord_ids").select("name_key,discord_id");
    if (missing(error)) return null;
    err(error); return new Map((data || []).map((r) => [r.name_key, r.discord_id]));
  }
  async function setDiscordId(key, id) {
    const { error } = id ? await sb.from("discord_ids").upsert({ name_key: key, discord_id: id }) : await sb.from("discord_ids").delete().eq("name_key", key);
    err(error);
  }

  /* ---- Hall of Fame (supabase/hall-of-fame.sql) ---- */
  /** Oppsettet { public, aliases, flags }. false = ikke tilgjengelig (skjult for andre enn arrangører), null = tabellen finnes ikke ennå. */
  async function hallConfig() {
    const { data, error } = await sb.from("hall_config").select("public,aliases,flags").eq("id", 1);
    if (missing(error)) return null;
    err(error); return (data && data[0]) || false;
  }
  async function setHallConfig(patch) { const { error } = await sb.from("hall_config").update(patch).eq("id", 1); err(error); }
  async function hallSeries() {
    const { data, error } = await sb.from("hall_series").select("id,league_id,name,car,start_m,end_m,podium,races,sort");
    err(error); return data || [];
  }
  async function saveHallSeries(id, row) {
    const r = { ...row, updated_at: new Date().toISOString() };
    const { error } = id ? await sb.from("hall_series").update(r).eq("id", id) : await sb.from("hall_series").insert(r); err(error);
  }
  async function deleteHallSeries(id) { const { error } = await sb.from("hall_series").delete().eq("id", id); err(error); }

  /** Sletter alle førerne i en liga (resultatene beholdes). */
  async function deleteAllDrivers(lid) { const { error } = await sb.from("drivers").delete().eq("league_id", lid); err(error); onWrite("drivers"); }
  function init(client, hooks) { sb = client; onWrite = hooks.onWrite; cache = hooks.cache; }
  return { init, db, videoOk, videoMax, videoList, videoExt, uploadVideo, videoName, listVideos, deleteVideos, hallConfig, setHallConfig, hallSeries, saveHallSeries, deleteHallSeries, deleteAllDrivers, discordHook, setDiscordHook, testDiscord, discordIds, setDiscordId, loadLeagues, loadDrivers, loadAllDrivers, loadResults, isAdmin, listAdmins, addAdmin, removeAdmin,
           loadProtests, loadEvents, isSteward, quota, fileProtest, stewardProtest, protestReply, deleteProtest, updateProtest, addEvents, listStewards, addSteward, removeSteward, setStaffName, staffNames, sendReset, setPassword, createAccount, accounts };
})();
