# CSL Resultater

Resultatprogram for Club Scandinavia League (CSL), en individuell iRacing-liga. Arrangørene setter opp
ligaen, importerer resultatfiler og eksporterer resultater og standings i CSL-designet. Alle kan se
standings og resultater uten å logge inn.

- Nettside: https://resultater.nsrc.no/ (GitHub Pages fra `main`, rotmappe; filen `CNAME` gir adressen.
  DNS: CNAME `resultater` → `jurgmaister.github.io` hos Domeneshop, styrt av NSRC. Den gamle adressen
  jurgmaister.github.io/csl-resultater sender videre.) Supabase Auth har ny Site URL og redirect `https://resultater.nsrc.no/**`.
- Data og innlogging: Supabase-prosjektet «CSL Resultater» (adresse og publishable key i `js/config.js`)
- Språk: grensesnittet er på norsk (bokmål), med valg av engelsk (`js/i18n.js`). Eksporterte tabeller (PDF/PNG/Excel) har engelske
  overskrifter, slik CSL poster dem på Discord i dag.

## Oppbygning

Ren statisk side uten byggesteg: åpne `index.html` via en lokal webserver (f.eks. `python -m http.server`).
Biblioteker lastes fra CDN: supabase-js (jsDelivr), jsPDF (cdnjs) og xlsx-js-style (jsDelivr), de to
siste først når noen eksporterer.

| Fil | Innhold |
|---|---|
| `index.html` | Oppsett, all CSS (fargetokens for lyst/mørkt tema) og script-tagger |
| `js/core.js` | Ren logikk uten DOM: lesing av CSV/JSON, poeng, Division 2, standings. Kan testes i Node (`module.exports`) |
| `js/export.js` | PDF, PNG (canvas), Excel og CSV i CSL-design. SDK-fil for overlay (standings og per løp) lages av `CORE.sdkCsv` (name,clubname,custid,points). Klubb = iRacing-flagget (`flair_name` i JSON, kolonne «Club»/«Flair» i CSV), lagret per fører i `leagues.config.clubs` (nøkkel `CORE.clubKey`: «c»+iRacing-ID eller «n»+navn) ved import. Klubb vises ikke på nettsiden (bare flagget, ikke team; iRacing-filene har ikke team), men brukes i SDK-filen. iRating (bare JSON: `newi_rating`/`oldi_rating`, rad `ir`) lagres på samme måte i `leagues.config.irating` (`{nøkkel: {v, at, n}}`, nyeste løp vinner, `CORE.iratingFrom`) og vises i Førere bare for innloggede |
| `js/data.js` | Supabase-lag med doc()/collection()-grensesnitt mot stier som `leagues/{id}/results/{rid}` |
| `js/app.js` | Grensesnittet: faner Schedule (runder med dato, session start `rounds[i].start`, løpsstart `rounds[i].race`, status og vinnere, pluss Raceday-programmet `leagues.config.raceday` = `[{session, min, info}]` med klokkeslett regnet fra start; løpsslutt `rounds[i].end` settes ved lagring = start + hele programmet, ellers løpsstart; tom løpsstart hentes fra første Heat/Race/Feature i programmet), Standings, Resultater (per løp, eller «Samlet» per runde: poeng i hvert løp og sum, `viewRoundSum`, `S.sel` = `sum-{runde}`; løp velges i nedtrekksmeny med piler (`racePicker`); knappen Full/Kompakt skjuler kolonnene med klassen `x`). Standings har også Full/Kompakt: kompakt = plass, fører, bak lederen, poeng, og trykk på en fører viser poeng per runde, straffer og fast bil (`stCompact`, `S.stOpen`). Valgene lagres i `localStorage` «csl-resview»/«csl-stview» (`viewMode`), uten valg kompakt på skjerm under 700 px, Protester, Importer, Førere, Oppsett liga (alt per liga, «Lagre oppsett») og Admin (arrangører, passord, stewards; gjelder alle ligaer, lagres med en gang); innlogging |
| `js/i18n.js` | Språkvalg norsk/engelsk (knappene NO/EN øverst; `?lang=en` i adressen, lagret i `localStorage` «csl-lang», ellers nettleserens språk: skandinavisk gir norsk, annet engelsk). Koden skriver tekst på norsk; på engelsk oversetter en MutationObserver tekstnoder og `placeholder`/`title`/`aria-label` med ordlisten `EN` (`{}` = verdi som settes inn). Ny tekst i grensesnittet må legges inn i `EN`, ellers vises den på norsk. Tekst i et eget element blir egen tekstnode: del opp sammensatte setninger med `<span>`. Tvetydige ord skrives direkte på riktig språk (`LAP`/`LAPS` i app.js: «runde» = lap). `data-notr` hindrer oversetting. Datoer bruker `I18N.locale` |
| `js/hall.js` | Hall of Fame, ren logikk uten DOM (Node-testbar): opptelling (`count`), navnekobling (`resolver`, `suggest`, `foldKeys`: ø = o/oe, tall bak navnet), `liveSeries` (liga som pågår, med proteststraffer), `racesFromFiles` (opplastede filer → løp), flagg |
| `js/release.js` | Versjonsnummer og release notes: `RELEASES` (nyeste først, `{v, date, no: [...], en: [...]}`), `APP_VERSION` = nyeste. Vises i bjella øverst til høyre (`relBell` i app.js) bare for arrangører og stewards; rød prikk til man har åpnet den (`localStorage` «csl-relseen») |
| `js/config.js` | Supabase-adresse og publishable key (offentlige, trygge i koden) |
| `supabase/schema.sql` | Tabeller, tilgangsregler (RLS) og sanntid |
| `supabase/protester.sql` | Protestsystemet alene (samme innhold som nederst i `schema.sql`), for eksisterende prosjekt |
| `supabase/passord.sql` | `admin_set_password()`: arrangør setter passord på en konto (samme innhold som nederst i `schema.sql`) |
| `supabase/flere-forere.sql` | Protest mot flere førere: kolonnen `protests.against_more` og nye `file_protest`/`protest_reply` (samme innhold som i `schema.sql`) |
| `supabase/navn.sql` | Navn på arrangører/stewards (`admins.name`, `stewards.name`) og `staff_names()` (bruker-ID → navn, bare for stewards) (samme innhold som nederst i `schema.sql`) |
| `supabase/skjult-liga.sql` | Skjult liga (`leagues.config.hidden`): bare arrangører kan lese (stewards også når `config.test`, «Testmiljø for stewards») ligaen og førere, resultater og protester i den (samme innhold som nederst i `schema.sql`) |
| `supabase/discord.sql` | Discord-varsel ved ny protest og anke: `discord_hooks` (webhook per liga), `discord_ids` (Discord-ID per førernavn, felles for alle ligaer), utløsere på `protests`/`protest_events` som poster med `pg_net`, `discord_test()`/`discord_result()` (samme innhold som nederst i `schema.sql`) |
| `supabase/hall-of-fame.sql` | Hall of Fame: `hall_series` og `hall_config` (samme innhold som nederst i `schema.sql`). Historikken 2015–2026 ble lagt inn med en egen fil som ikke ligger i repoet |
| `supabase/flere-videoer.sql` | Inntil 4 videoer per protest, svar og anke (`protest_video_max()`): `video` har én lenke per linje, renset av `protest_vids()`; nye `file_protest`, `protest_reply`, `protest_upload_ok` og `protest_videos` (samme innhold som i `schema.sql`). Ikke kjørt = skjemaet viser plass til én |
| `supabase/synlige-svar.sql` | Svar og nye bevis i en sak er synlige for alle (`protest_reply` skriver `private` = false). Vurderinger, utkast og notater er fortsatt private (samme innhold som i `schema.sql`) |
| `supabase/video.sql` | Opplasting av video i protester: bøtten `protest-video` i Supabase Storage, regler, `protest_upload_ok()` og `protest_videos()` (samme innhold som nederst i `schema.sql`) |

Lenke per liga: `?liga=<lenkenavn>&side=schedule|standings|resultater|protester|forere|hall-of-fame&sak=<nr>` (`#protest` åpner skjemaet). Hall of Fame har egen adresse uten liga: `?side=hall-of-fame`. Lenkenavn = `leagues.config.slug`, ellers laget av navnet (`slugify`); adresselinjen holdes i takt med liga/fane/sak (`syncUrl`). Lenkene vises under Oppsett liga.

Innlogging: `onAuthStateChange` må registreres rett etter `createClient`, ellers går `PASSWORD_RECOVERY`
fra «Glemt passord?»-lenken tapt. Arrangører lager kontoer for andre med en egen klient
(`persistSession: false`), slik at de selv ikke blir logget ut.
| `assets/csl-logo.jpg` | CSL-logoen (vikinghode) |

## Databasen

Tabeller: `leagues` (navn + `config` jsonb med runder, løp, poengskala, divisjoner, logo, `stStyle` = stil på standings-tabellen: "" standard, "A" linjer, "B" annenhver runde med farge, "C" som B + uthevet total og faste navn; bare nettsiden, ikke eksport),
`drivers`, `results` (`rid` = `r{runde}-{løpsnøkkel}`, f.eks. `r1-H`; rader, straff, halve poeng og
løpstid i `data` jsonb) og `admins` (e-post for arrangører).
Alle kan lese, unntatt skjulte ligaer (`config.hidden`, valget «Aktiv: synlig for alle» under Oppsett liga), som bare arrangører ser. Er en skjult liga merket som testmiljø (`config.test`, valget «Testmiljø for stewards»), ser stewards den også. Bare innloggede som står i `admins` (sjekkes med `is_admin()`) kan skrive.

Protester: `protests` (sak per liga med løpende `no`, `decision` jsonb), `protest_events` (sakshistorikk;
`private` = bare stewards ser den; `token` -1/+1 teller protester per fører per runde) og `stewards`
(`is_steward()` = arrangør eller steward). Førere logger ikke inn: de skriver bare via funksjonene
`file_protest` og `protest_reply` (åpne for `anon`), som sjekker at førerne var med i løpet, frist,
video og antall protester (`protest_quota`). Stewards skriver direkte i `protests`/`protest_events`.
Oppsettet ligger i `leagues.config.protests` (`CORE.protestDefaults`), også reglene stewards velger i
avgjørelsen (`rules`; `CORE.protestRules` legger alltid til «99 Annet» med fritekst). `#protest` i adressen åpner skjemaet.
En protest kan gjelde flere førere: `against_driver` + `against_more` (jsonb `[{id, name}]`, param `p_more` i `file_protest`).
Avgjørelsen er lik for alle, men stewards krysser av hvem den gjelder: `decision.drivers` `[{id, name}]` (eldre saker har bare
`decision.driver`; les med `CORE.decisionDrivers`). Med «Ulik avgjørelse per fører» (`decision.per` = true) har hver fører egen
`outcome` («pen»/«warn»/«nfa») og `pens` i `decision.drivers`, og `decision.outcome` er den strengeste; les alltid per fører med `CORE.decisionFor`. Innloggede arrangører og stewards kan sende inn som «Race Control»
(`by_driver` null, `by_name` = navnet), skrevet rett i tabellen med `DATA.stewardProtest`, uten kvote og frist.
«Behandle saken»: hver steward legger inn sin vurdering som privat hendelse `kind: "assess"` (`text` = JSON `{sum, sug, pen, comment}`); siste per steward siden siste avgjørelse/gjenåpning/anke vises i saken og i «Avgjør sak». Utkast til avgjørelse: «Lagre utkast» skriver en privat hendelse `kind: "draft"` med `text` = JSON `{sum, d}` (hele skjemaet, også internt notat); siste utkast etter siste avgjørelse/gjenåpning/anke fylles inn i skjemaet. Ingen frist for å publisere. Navn: utad står det «Stewards»; internt viser sakshistorikken «Steward · Navn» ut fra `protest_events.user_id` og `staff_names()`.
Discord-varsler: to kanaler per liga, førernes (`discord_hooks`, tagger motparten) og stewardenes (`discord_steward_hooks`, samme varsler uten tagging, `p_steward` i SQL). Webhook-adressene er hemmelige og ligger bare i de to tabellene (kun arrangører), aldri i `leagues.config` (alle kan lese den) eller i koden. Slås på under Oppsett liga. Meldingen lages i SQL (`discord_protest`); svarfrist og hvem som skal svare må følge `CORE.responseStatus`. Feil i varselet stopper aldri protesten. Skjulte ligaer varsler ikke. Discord-ID-ene vedlikeholdes i «Førerdatabase» under Førere (`viewDriverDb`, bare arrangører): alle førere på tvers av ligaene, én rad per navn (`CORE.norm`), hentet med `DATA.loadAllDrivers`.
Opplastet video: førere (uten innlogging) kan laste opp MP4/MOV/WebM, maks 50 MB (grensen på gratisplanen), med tus-js-client (`DATA.uploadVideo`) til `protest-video/{liga}/{uuid}.{type}` når de sender skjemaet. Adressen lagres i det
vanlige feltet `video` (én lenke per linje, les med `DATA.videoList`). `protest_upload_ok` stopper opplasting når ligaen har `protests.upload` = false, 900 MB er brukt eller 40 videoer er lastet opp siste time; svarer den nei (eller mangler), viser skjemaet bare lenke. Slettes en video
under Admin, står det «slettet» i `video`. Videoer eldre enn 14 dager i ferdige saker (`done` i `protest_videos()`) slettes automatisk av `purgeVideos` når en arrangør åpner siden innlogget. Filer må slettes via Storage-API-et, aldri med SQL. Gratisplanen har 5 GB trafikk i måneden, så spilleren henter bare metadata før noen trykker play.
Hall of Fame (fanen `hall`, `viewHall` i app.js) gjelder på tvers av ligaene. `hall_series` = én rad per avsluttet sesong (`podium`, `races` `[{l, t, p}]`), låst også om ligaen slettes.
Ligaer uten rad i `hall_series` regnes ut fra resultatene hver gang siden åpnes, og teller bare i Race podiums til en arrangør trykker «Avslutt sesong». Skjulte ligaer og ligaer med `leagues.config.hall` = false teller ikke.
Eksporten tar med topp 10 (standard) eller alle førere (`hallTop`, `localStorage` «csl-halltop»). Bare totalpallen teller, ikke Division 2. Rekkefølge: flest 1.-plasser, så 2., så 3.; helt like deler plass. `hall_config` (én rad): `public` (valget under Admin; uten det kan bare arrangører lese, også i databasen),
`aliases` (navn → navnet det telles under; peker det på seg selv er «ikke samme fører» besvart) og `flags` (land per navn). Navnene i `hall_series` endres aldri ved sammenslåing.
Endringer i skjemaet må kjøres manuelt i Supabase SQL Editor og legges inn i `supabase/schema.sql`.
Legg aldri inn `service_role`- eller secret-nøkkelen, og ingen e-postadresser, i koden.

## Regler for resultater

- Formater: CSV fra iRaceControl (har kolonnen «Car Type»; Interval = avstand til bilen foran, summeres
  til gap til vinneren), CSV fra iRacing (Interval = gap til leder) og JSON fra iRacing (`interval` = gap til leder i 1/10000 s,
  kuttes til tusendeler som hos iRacing). Før v1.10 ble JSON-gap summert; `CORE.fixGaps` retter gamle rader når de leses (`gapLead` = riktig).
- Divisjon: «Car Class ID» i filen (1 = Div 1, 2 = Div 2) hvis den finnes, ellers førerlisten.
- Poeng etter plassering i klassen. Standard CSL-skala: 60-54-49-45-42-39-37-35-33-31, deretter 29 og
  ned med 1. Division 2 har egen rangering og egen poengfordeling (beste Div 2-fører får full poengsum).
- Status som begynner med «DQ» (f.eks. «DQInv») gir 0 poeng. Straff per fører: poengtrekk, DNF, DNS
  eller DSQ. DSQ flytter de bak opp en plass.
- Vinneren viser total løpstid: kolonnen «Race Time» hvis filen har den, ellers snittid × runder, eller
  tid lagt inn manuelt.
- Bonus for fast bil (`leagues.config.carBonus` = `{enabled, pts, min, per}`; `per` = "season" (standard, én gang ved sesongslutt), "round" eller "race" (pts per runde/løp man kjører fra andre runde man kjører, halvert ved halve poeng, all bonus mistes ved bilbytte; `amount` i statusen), valgfritt; `min` = minste antall løp, 0 = ingen grense, «lost» når det ikke lenger kan nås): `pts` gis én gang, når alle løp i
  sesongen har resultat, til førere som har brukt samme bil i alle løp de kjørte (bilen i første løp; løp de sto over teller ikke; sammenlignet på bilnavnet). `CORE.carBonusStatus`
  sjekker etter hvert løp: «ok» (ligger an), «lost» (byttet bil, med `why`) og «won». Legges til
  `total` i `computeStandings` (`row.bonus`, `row.car`), utenom tellende løp. Ikke i poengene per løp.
- Lik poengsum avgjøres av beste enkeltresultater (største poeng først).
- Straffer fra protestsaker lagres ikke i resultatet, men beregnes fra avgjorte saker (`decision.apply`,
  status `decided`/`closed`) med `CORE.protestPens` og sendes inn i `computeRace`/`computeStandings`.
  Gjenåpnes en sak, forsvinner straffen til den er avgjort på nytt. En sak kan ha flere straffer
  (`decision.pens`, eldre saker har bare `decision.pen`; les med `CORE.decisionPens`). Typer: poengtrekk, tidsstraff
  (sekunder på tiden for førere på samme runde som vinneren, sorterer på nytt) og DSQ. Manuelle straffer
  i `results.data.pen` kommer i tillegg.
- Protestfrist: rundens dato + løpsslutt (`rounds[i].end`, «HH:MM») + `deadlineH` timer (12–168, Europe/Oslo).
  Uten løpsslutt regnes den fra midnatt etter datoen. Runder uten dato har ingen frist. Samme regel i `file_protest` (SQL).
- Svarfrist for den det protesteres mot: innsending (ved anke: anken) + `protests.responseH` timer (standard 24, 0 = ingen frist),
  `CORE.responseStatus`. Bare veiledende, ikke sperret i SQL: svar tas imot til saken er avgjort. Stewards må bekrefte for å
  publisere før fristen når noen ikke har svart. Svar er åpne hendelser fra v1.13 (`synlige-svar.sql`), og eldre svar ble åpnet i v1.14; «Har svart / Har ikke svart» vises likevel bare for stewards.

## Design

Fargetema på eksportene velges per liga (`leagues.config.theme`, `EXPORT.THEMES`): «csl» (standard, under), «gt4» (grønn tittel, rød header, grønne striper) «pcup» (blå tittel, lilla header, blå striper) og «academy» (grå tittel, blå header, lyse/blå striper). Eksportene følger CSL-designet: rød tittelstripe (#FC0003), grønn header (#8ED152), blå stripete rader,
logo til venstre, gull/sølv/bronse for 1./2./3. plass i hvert løp. Selve nettsiden bruker alltid lyst tema
(`data-theme="light"` på `<html>`, uansett nettleserens innstilling; de mørke fargetokenene ligger der fortsatt) i Barlow / Barlow Condensed.

Tabelloverskrifter står fast ved blaing: `fitTables` i app.js gir `.tablewrap` klassen `fit` (får plass i bredden, følger siden under toppmenyen, `--hdr`) eller `box` (for bred, blar i egen ramme). `.viewhead.stick` (Hall of Fame) står også fast fra 700 px bredde; høyden ligger i `--stk`.

## Arbeidsflyt

- Commit og push til `main`; GitHub Pages publiserer automatisk på et par minutter.
- Hver oppdatering som publiseres, får nytt versjonsnummer og release note: legg en ny versjon øverst i `RELEASES` i
  `js/release.js` (1.1 → 1.2 osv., 2.0 ved store endringer) med dagens dato og korte punkter på norsk og engelsk om hva som er
  endret, skrevet for arrangører og stewards. Gjelder fra versjon 1.0 (fargetema Academy, 14. desember 2026).
- Bytt `?v=` på script-taggene i `index.html` (til dagens dato) når JS-filer endres, ellers kan
  nettleseren bruke en gammel kopi.
- Bruk GitHubs noreply-adresse som commit-forfatter, ikke en privat e-post.
- Test logikk i `js/core.js` med Node mot eksempelfiler før endringer i poeng eller import.

## Åpent

- Ingen åpne punkter.

## Drift

- Supabase setter gratisprosjekter på pause etter 7 dager uten databaseaktivitet. `.github/workflows/supabase-keepalive.yml`
  gjør et lite oppslag i `leagues` hver andre dag (kan også kjøres manuelt under Actions). GitHub slår av planlagte
  jobber i repoer uten commits på 60 dager; da må jobben slås på igjen under Actions.
