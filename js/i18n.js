/* CSL Resultater – språk (norsk / engelsk)
   Koden skriver all tekst på norsk. På engelsk oversettes teksten i siden når den vises
   (MutationObserver): hele tekstnoder og attributtene placeholder, title og aria-label slås opp i EN.
   «{}» i en nøkkel står for en verdi (tall, navn, dato), som settes inn på samme plass i oversettelsen.
   Tekst som ikke finnes i EN, blir stående på norsk. Elementer med data-notr oversettes ikke. */
const I18N = (() => {
  const KEY = "csl-lang";
  const store = { get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }, set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} } };
  const qp = new URLSearchParams(location.search).get("lang");
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || "";
  // Valg i adressen, så lagret valg, ellers nettleserens språk (skandinavisk → norsk, annet → engelsk)
  let lang = qp === "en" || qp === "no" ? qp : store.get() || (!nav || /^(nb|nn|no|da|sv)\b/i.test(nav) ? "no" : "en");
  if (lang !== "en") lang = "no";

  const EN = {
    // ---- opplastet video
    "Lim inn lenke": "Paste link", "Last opp fil": "Upload file", "Velg videofil": "Choose a video file", "Lenke til video": "Link to video", "Laster opp video…": "Uploading video…",
    "MP4, MOV eller WebM, maks {} MB. MP4 virker best. Klipp videoen så den bare viser hendelsen. Er den for stor, legg den på YouTube og lim inn lenken. Videoen slettes etter {} dager, men aldri før saken er ferdig behandlet.": "MP4, MOV or WebM, max {} MB. MP4 works best. Trim the video so it only shows the incident. If it is too big, put it on YouTube and paste the link. The video is deleted after {} days, but never before the case is finished.",
    "Filen må være MP4, MOV eller WebM. Replayfiler fra iRacing kan ikke spilles av.": "The file must be MP4, MOV or WebM. iRacing replay files cannot be played.",
    "Videoen er {}. Grensen er {} MB. Klipp den kortere, eller bruk en lenke.": "The video is {}. The limit is {} MB. Trim it, or use a link.",
    "Videoen er for stor. Grensen er 50 MB.": "The video is too big. The limit is 50 MB.", "Videoen ble ikke tatt imot. Bruk en lenke i stedet.": "The video was not accepted. Use a link instead.",
    "Fikk ikke lastet opp videoen. Sjekk nettforbindelsen og prøv igjen.": "Could not upload the video. Check your connection and try again.", "Legg ved minst én video, som lenke eller fil.": "Attach at least one video, as a link or a file.", "Legg ved en lenke til video.": "Attach a link to a video.",
    "Du kan legge ved inntil {} videoer.": "You can attach up to {} videos.", "+ Legg til en video": "+ Add a video", "Video {} ↗": "Video {} ↗",
    "Videoen er slettet for å frigjøre plass.": "The video has been deleted to free up space.", "Videoen er slettet.": "Video deleted.", "{} videoer er slettet.": "{} videos deleted.",
    "Førere kan laste opp video som fil (maks 50 MB)": "Drivers can upload video as a file (max 50 MB)",
    "Videoer eldre enn {} dager slettes automatisk når en arrangør er innlogget på siden. Er saken ikke avgjort, eller kan den fortsatt ankes, blir videoen liggende til den er ferdig.": "Videos older than {} days are deleted automatically when an organiser is logged in on the site. If the case is undecided, or can still be appealed, the video is kept until it is finished.",
    "Opplastede videoer": "Uploaded videos", "Videoer førere har lastet opp i protester, i alle ligaer. Når plassen er brukt opp, kan førere bare legge ved lenker til dere har slettet noe.": "Videos drivers have uploaded in protests, in all leagues. When the space is used up, drivers can only attach links until you delete something.",
    "{} av {} MB er brukt": "{} of {} MB used", "Slett {} videoer i ferdige saker ({})": "Delete {} videos in finished cases ({})", "Slette for godt? Sakene beholdes, men uten video.": "Delete permanently? The cases are kept, but without video.", "Slette for godt?": "Delete permanently?",
    "Uten sak": "No case", "Se": "View", "Ingen videoer er lastet opp.": "No videos have been uploaded.", "Kunne ikke hente videoene. Last siden på nytt.": "Could not load the videos. Reload the page.",
    "Opplasting av video er ikke satt opp i databasen ennå. Kjør": "Video upload is not set up in the database yet. Run",
    // ---- Hall of Fame
    "Topp 10": "Top 10", "Førere i filen": "Drivers in the file",
    "Hall of Fame": "Hall of Fame", "Race podiums": "Race podiums", "Sesonger": "Seasons", "Sesong": "Season", "Periode": "Period", "Land": "Country", "Ikke valgt": "Not set", "Pågår": "In progress",
    "Sammenlagtpall i {} sesonger siden {}. Trykk på en fører for detaljer.": "Championship podiums in {} seasons since {}. Click a driver for details.",
    "Pallplasser i {} løp siden {}. Trykk på en fører for detaljer.": "Podium finishes in {} races since {}. Click a driver for details.",
    "{} avsluttede sesonger. Trykk på en sesong for å se pallen i hvert løp.": "{} finished seasons. Click a season to see the podium in each race.",
    "Ikke offentlig": "Not public", "Bare arrangører ser denne siden. Vis den for alle under Admin.": "Only organisers can see this page. Show it to everyone under Admin.",
    "Kunne ikke hente Hall of Fame. Last siden på nytt.": "Could not load the Hall of Fame. Reload the page.",
    "+ Legg til tidligere sesong": "+ Add past season", "Legg til tidligere sesong": "Add past season", "Avslutt sesong": "Finish season", "Rediger sesong": "Edit season", "Rediger": "Edit",
    "{} av {} løp er kjørt": "{} of {} races completed", "Ingen løp er registrert.": "No races registered.",
    "Samme fører?": "Same driver?", "Navnene ligner. Svarer du ja, telles pallplassene sammen.": "The names are similar. If you answer yes, their podiums are counted together.",
    "Ja, samme": "Yes, same", "Nei, to førere": "No, two drivers", "Navn som telles sammen": "Names counted together",
    "Bruk dette når en fører har byttet navn eller er skrevet ulikt.": "Use this when a driver has changed name or is spelled differently.",
    "Del opp": "Split", "Slå sammen": "Merge", "Navnet som skal bort": "Name to replace", "Navnet som skal stå": "Name to keep",
    "Kontroller pallen før du lagrer. Etterpå er sesongen låst, også om ligaen slettes.": "Check the podium before saving. The season is then locked, even if the league is deleted.",
    "Rett det som er feil, og lagre.": "Correct what is wrong, then save.", "Last opp resultatfilene, kontroller pallen og lagre.": "Upload the result files, check the podium and save.",
    "Bare {} av {} løp har resultat.": "Only {} of {} races have results.", "{} protester er ikke avgjort. Avgjør dem først, så straffene kommer med.": "{} protests are undecided. Decide them first so the penalties are included.",
    "Lagre sesongen": "Save season", "Slutt": "End", "Resultatfiler": "Result files", "Slipp alle resultatfilene her": "Drop all the result files here",
    "JSON eller CSV, flere om gangen. Eller trykk for å velge.": "JSON or CSV, several at once. Or click to choose.", "Leser filene…": "Reading the files…", "{} filer er lest.": "{} files read.",
    "Bilklasse": "Car class", "Alle klasser samlet": "All classes together", "Filene har flere bilklasser. Lag én sesong per klasse hvis de hadde hver sin tabell.": "The files have several car classes. Create one season per class if each had its own table.",
    "Sammenlagt": "Championship", "Forslag med standard CSL-poeng, uten straffer og strykninger:": "Suggestion using standard CSL points, without penalties and dropped results:",
    "Pallen i hvert løp": "Podium in each race", "+ Legg til løp": "+ Add race",
    "Låse opp? Sesongen teller igjen fra ligaen, og sammenlagtpallen fjernes til du avslutter på nytt.": "Unlock? The season counts from the league again, and the championship podium is removed until you finish it again.",
    "Slette sesongen og pallplassene i den?": "Delete the season and its podiums?", "Lås opp": "Unlock", "Lås opp sesongen": "Unlock season", "Slett sesongen": "Delete season",
    "Skriv navnet på sesongen.": "Enter the season name.", "Fyll inn vinneren sammenlagt.": "Enter the championship winner.", "Skriv måneden som 2026-06.": "Enter the month as 2026-06.",
    "Samme fører står to ganger på sammenlagtpallen.": "The same driver appears twice on the championship podium.", "Samme fører står to ganger på pallen i {}.": "The same driver appears twice on the podium in {}.",
    "Sesongen er lagret.": "Season saved.", "Sesongen er slettet.": "Season deleted.", "Sesongen er låst opp.": "Season unlocked.", "Svaret er lagret.": "Answer saved.", "Landet er lagret.": "Country saved.",
    "Navnene telles nå sammen.": "The names are now counted together.", "Navnene telles hver for seg igjen.": "The names are counted separately again.", "Navnene telles allerede sammen.": "The names are already counted together.",
    "Fant ikke navnet «{}» i historikken.": "The name “{}” was not found in the history.",
    "Vis Hall of Fame for alle": "Show Hall of Fame to everyone", "Alle som åpner nettsiden ser Hall of Fame, Race podiums og Sesonger.": "Everyone who opens the website sees Hall of Fame, Race podiums and Seasons.",
    "Bare innloggede arrangører ser siden. Sett på haken når den er klar for alle.": "Only logged-in organisers see the page. Tick the box when it is ready for everyone.",
    "Hall of Fame er nå synlig for alle.": "Hall of Fame is now visible to everyone.", "Hall of Fame er skjult for andre enn arrangører.": "Hall of Fame is hidden from everyone except organisers.",
    "Hall of Fame er ikke satt opp i databasen ennå. Kjør": "Hall of Fame is not set up in the database yet. Run",
    "Teller i Hall of Fame og Race podiums": "Counts in Hall of Fame and Race podiums", "Ta bort haken for testligaer. Skjulte ligaer teller aldri.": "Untick for test leagues. Hidden leagues never count.",
    "Skal sesongen telle i Hall of Fame etterpå, må du avslutte den der først (Hall of Fame → Sesonger → «Avslutt sesong»).": "If the season should still count in the Hall of Fame, finish it there first (Hall of Fame → Seasons → “Finish season”).",
    "Norge": "Norway", "Sverige": "Sweden", "Danmark": "Denmark", "Finland": "Finland", "Island": "Iceland", "Østerrike": "Austria", "Belgia": "Belgium", "Tyskland": "Germany", "Estland": "Estonia", "Spania": "Spain", "Frankrike": "France", "Storbritannia": "United Kingdom", "Irland": "Ireland", "Italia": "Italy", "Litauen": "Lithuania", "Latvia": "Latvia", "Nederland": "Netherlands", "Polen": "Poland",
    // ---- topp, faner, innlogging
    "Liga": "League", "+ Ny liga": "+ New league", "Schedule": "Schedule", "Standings": "Standings", "Resultater": "Results", "Protester": "Protests",
    "Importer": "Import", "Førere": "Drivers", "Oppsett liga": "League setup", "Admin": "Admin", "Seksjoner": "Sections",
    "Logg inn": "Log in", "Logg ut": "Log out", "{} – trykk for å bytte passord": "{} – click to change password",
    "CSL Resultater – til forsiden": "CSL Results – home",
    "Du er logget inn som {}, men er ikke lagt til som arrangør. Be en arrangør legge deg til under Oppsett → Arrangører.": "You are logged in as {}, but you have not been added as an organiser. Ask an organiser to add you under Admin.",
    "Du ser resultatene uten å være logget inn. Arrangører": "You are viewing the results without logging in. Organisers",
    "logger inn": "log in", "for å importere og redigere.": "to import and edit.",
    "(skjult)": "(hidden)", "(testmiljø)": "(test environment)",
    "Henter ligaer…": "Loading leagues…", "Får ikke kontakt med lagringen ennå. Siden prøver videre.": "Cannot reach the database yet. The page keeps trying.",
    "Noe gikk galt": "Something went wrong", "Noe gikk galt. Prøv igjen.": "Something went wrong. Please try again.",
    "Ligadataene kan ikke leses akkurat nå ({}).": "The league data cannot be read right now ({}).",
    "Skjult liga": "Hidden league", "Testmiljø: bare arrangører og stewards ser denne ligaen.": "Test environment: only organisers and stewards can see this league.",
    "Bare arrangører ser denne ligaen.": "Only organisers can see this league.",
    "Gjør den synlig under Oppsett liga → Serien → «Aktiv: synlig for alle».": "Make it visible under League setup → Series → “Active: visible to everyone”.",
    "{} Gjør den synlig under Oppsett liga → Serien → «Aktiv: synlig for alle».": "{} Make it visible under League setup → Series → “Active: visible to everyone”.",
    "Fant ingen liga som heter «{}».": "No league called “{}” was found.", "Fant ikke sak #{}.": "Case #{} was not found.", "Fant ikke sak #{}": "Case #{} was not found",
    "Kunne ikke hente ligaen: {}": "Could not load the league: {}",
    "For arrangører og stewards. Alle kan se standings og resultater, og sende inn protester, uten å logge inn.": "For organisers and stewards. Everyone can view standings and results, and file protests, without logging in.",
    "E-post": "Email", "Passord": "Password", "Glemt passord?": "Forgot password?", "Glemt passord": "Forgot password",
    "Første gang? Lag passord": "First time? Create a password", "Har du allerede konto?": "Already have an account?",
    "Første gang? Lag et passord for e-postadressen din. Du får tilgang når en arrangør har lagt deg til som arrangør eller steward under Oppsett.": "First time? Create a password for your email address. You get access once an organiser has added you as an organiser or steward.",
    "Lag passord": "Create password", "Opprett konto": "Create account", "Velg passord (minst 8 tegn)": "Choose a password (at least 8 characters)",
    "Gjenta passordet": "Repeat the password", "Tilbake til innlogging": "Back to login", "Send lenke": "Send link", "Send lenke for nytt passord": "Send password reset link",
    "Skriv e-postadressen din, så sender vi en lenke der du kan velge nytt passord.": "Enter your email address and we will send you a link to choose a new password.",
    "Sjekk e-posten": "Check your email", "Vi har sendt en lenke til": "We have sent a link to",
    ". Trykk på lenken i e-posten for å velge nytt passord.": ". Click the link in the email to choose a new password.",
    ", hvis kontoen finnes.": ", if the account exists.",
    "Finner du den ikke, sjekk søppelpost. Supabase sender bare noen få slike e-poster i timen.": "If you cannot find it, check your spam folder. Supabase only sends a few of these emails per hour.",
    "Nytt passord": "New password", "Nytt passord (minst 8 tegn)": "New password (at least 8 characters)", "Lagre passord": "Save password",
    "Velg et nytt passord for {}.": "Choose a new password for {}.", "kontoen din": "your account",
    "Feil e-post eller passord.": "Wrong email or password.", "For mange forsøk. Vent litt og prøv igjen.": "Too many attempts. Wait a little and try again.",
    "E-postadressen er ikke bekreftet. Slå av «Confirm email» i Supabase, eller trykk på lenken i e-posten.": "The email address is not confirmed. Turn off “Confirm email” in Supabase, or click the link in the email.",
    "Passordene er ikke like.": "The passwords do not match.", "Passordet er for svakt. Bruk minst 8 tegn.": "The password is too weak. Use at least 8 characters.",
    "Passordet er lagret.": "The password has been saved.", "Kontoen er opprettet, og du er logget inn.": "The account has been created, and you are logged in.",
    "Kontoen er opprettet. Bekreft e-postadressen via lenken i e-posten.": "The account has been created. Confirm your email address using the link in the email.",
    "Kontoen finnes allerede. Logg inn, eller bruk «Glemt passord?».": "The account already exists. Log in, or use “Forgot password?”.",
    "Lenken er utløpt eller allerede brukt. Be om en ny med «Glemt passord?».": "The link has expired or has already been used. Request a new one with “Forgot password?”.",
    "Lenken virket ikke ({}). Be om en ny.": "The link did not work ({}). Request a new one.",
    "Supabase er ikke satt opp ennå. Fyll inn adresse og nøkkel i js/config.js.": "Supabase is not set up yet. Fill in the URL and key in js/config.js.",
    "Avbryt": "Cancel", "Tilbake": "Back", "Lagre": "Save", "Slett": "Delete", "Fjern": "Remove", "Legg til": "Add", "Ferdig": "Done", "Søk": "Search",
    "Du har bare lesetilgang til denne ligaen.": "You only have read access to this league.",
    "Lagringen er full. Slett gamle ligaer eller resultater og prøv igjen.": "Storage is full. Delete old leagues or results and try again.",
    "Kunne ikke lagre: {}": "Could not save: {}", "ukjent feil": "unknown error",

    // ---- ny liga
    "Ingen ligaer ennå": "No leagues yet", "Arrangørene har ikke satt opp en liga her ennå.": "The organisers have not set up a league here yet.",
    "Ny liga": "New league", "første liga": "first league", "Opprett liga": "Create league", "Navn på serien": "Series name", "Ligaen er opprettet.": "The league has been created.",
    "Starter med CSL-oppsettet: 6 runder med Heat og Feature, poeng 60-54-49-45-42-39-37-35-33-31 og videre ned, og egen tabell for Division 2. Alt kan endres under Oppsett.": "Starts with the CSL setup: 6 rounds with Heat and Feature, points 60-54-49-45-42-39-37-35-33-31 and further down, and a separate table for Division 2. Everything can be changed under Setup.",

    // ---- schedule
    "Kjørt": "Completed", "Neste": "Next", "Venter på resultat": "Awaiting results", "Bane ikke satt": "Track not set", "Dato ikke satt": "Date not set",
    "session start": "session start", "løpsstart": "race start", "Vinner: {}": "Winner: {}", "Resultat": "Result", "Raceday": "Raceday",
    "Runde": "Round", "Runde {}": "Round {}", "Runder": "Rounds", "{} · {} runder · {} kjørt": "{} · {} rounds · {} completed",
    "Time": "Time", "Session": "Session", "Duration": "Duration", "Info": "Info", "End": "End",
    "Programmet for en løpskveld. Klokkeslettene regnes ut fra session start på runden.": "The programme for a race evening. Times are calculated from the session start of the round.",

    // ---- standings
    "Standings fylles ut så snart første løp er importert.": "Standings are filled in as soon as the first race has been imported.",
    "Alle førere": "All drivers", "Alle løp": "All races", "Div 1": "Div 1", "Div 2": "Div 2", "Division 2": "Division 2", "Div": "Div",
    "Tabell": "Table", "Visning": "View", "Totalt": "Total", "Total": "Total", "Fører": "Driver", "Pos": "Pos", "Poeng": "Points", "Bil": "Car",
    "Foreløpig": "Provisional", "Foreløpig resultat": "Provisional result",
    "{} av {} løp kjørt{}": "{} of {} races completed{}", " · alle løp teller": " · all races count", "· alle løp teller": "· all races count",
    "Best {} results count. Struck-out results are dropped.": "Best {} results count. Struck-out results are dropped.",
    "{} til behandling ({}). Standings blir endelige når sakene er avgjort.": "{} under review ({}). Standings become final when the cases are decided.",
    "1 protest er": "1 protest is", "protester er": "protests are", "{} protester er": "{} protests are",
    "Straffer og advarsler i sesongen": "Penalties and warnings this season", "Straffer og advarsler fra protestsaker": "Penalties and warnings from protest cases",
    "Alle avgjørelser med lenke til saken": "All decisions with a link to the case",
    "Bonus for samme bil i alle løp": "Bonus for the same car in all races", "Ligger an": "On track", "mistet bonusen": "lost the bonus",
    "Samme bil i alle løp: {}": "Same car in all races: {}", "{}: samme bil i alle løp så langt ({}), {} løp kjørt{}": "{}: same car in all races so far ({}), {} races driven{}",
    "Byttet fra {} til {} i {}": "Switched from {} to {} in {}", "Kjørte {} løp, minst {} kreves ({} igjen)": "Drove {} races, at least {} required ({} left)",
    "Kjørte {} løp, minst {} kreves": "Drove {} races, at least {} required", "så langt.": "so far.",
    "(minst {} løp)": "(at least {} races)", ", gis når alle løp er kjørt": ", awarded when all races have been run",
    ", fra andre runde man kjører (lagt til)": ", from the second round driven (added)", "(lagt til)": "(added)", "per løp": "per race", "per runde": "per round",
    "Protest til behandling mot føreren": "Protest under review against the driver", "Protest til behandling · Sak #{}": "Protest under review · Case #{}",
    "Straff · {}": "Penalty · {}", "Advarsel · {}": "Warning · {}", "{} · Sak #{}": "{} · Case #{}", "Straff": "Penalty", "Advarsel": "Warning",
    "{} straff, {} advarsel": "{} penalty, {} warning",

    // ---- resultater
    "Ingen resultater ennå": "No results yet", "Ingen resultat importert for dette løpet.": "No result imported for this race.",
    "Velg et løp. Fylte knapper har resultat.": "Choose a race. Filled buttons have results.",
    "Løp": "Race", "Plass i løpet": "Position in race", "Poeng i løpet": "Points in race", "Gap": "Gap", "Inc": "Inc", "Beste runde": "Best lap", "Ledet": "Led",
    "Divisjon": "Division", "Divisjon fra {}": "Division from {}", "fil": "file", "fører": "driver", "standard": "default", "fra filen": "from the file",
    "Opp {} plass(er) etter straff": "Up {} place(s) after penalty", "Ned {} plass(er) etter straff": "Down {} place(s) after penalty",
    "Løpstid vinner": "Winner's race time", "Total løpstid for vinneren": "Total race time for the winner", "beregnet fra snittid × runder": "calculated from average lap × laps",
    "lagt inn manuelt": "entered manually", "Halve poeng": "Half points", "Straffer i dette løpet": "Penalties in this race",
    "Lagt inn av arrangør i resultatet": "Entered by an organiser in the result", "Ikke lagt inn i resultatet": "Not applied to the result", "ikke i resultatet": "not in the result",
    "Straff: straffer gis av stewards i protestsaker og vises med lenke til saken. Status DQ i filen gir 0 poeng automatisk.{}": "Penalties: penalties are given by stewards in protest cases and shown with a link to the case. Status DQ in the file gives 0 points automatically.{}",
    "Importert {}": "Imported {}", "Skriv tiden som mm:ss.000, for eksempel 20:20.571.": "Enter the time as mm:ss.000, for example 20:20.571.",
    "Løpstiden er lagret.": "The race time has been saved.", "Løpstiden er fjernet.": "The race time has been removed.",
    "Resultatet er slettet.": "The result has been deleted.", "Resultatet er lagret.": "The result has been saved.", "Se detaljer": "See details",
    "Eksporten feilet.": "The export failed.", "Filen er lastet ned.": "The file has been downloaded.", "Filen for SDK er lastet ned.": "The SDK file has been downloaded.",
    "Filen er lastet ned. {} fører{} mangler iRacing-ID og blir ikke koblet i SDK: {}{}": "The file has been downloaded. {} driver{} lack an iRacing ID and will not be linked in the SDK: {}{}",
    "En nedlasting venter allerede på svar.": "A download is already waiting for an answer.", "Nedlasting er ikke tilgjengelig i denne visningen.": "Download is not available in this view.",
    "{} for overlay i SDK Gaming: name, clubname, custid, points": "{} for overlay in SDK Gaming: name, clubname, custid, points",
    "Hele sesongen (PDF)": "Whole season (PDF)",

    // ---- protester (offentlig)
    "Henter protester…": "Loading protests…", "Ingen protester ennå": "No protests yet", "Ingen saker passer filteret": "No cases match the filter",
    "Send inn protest": "File a protest", "Send inn hendelser, og følg stewardenes avgjørelser og anker. Alle kan lese sakene.": "Report incidents, and follow the stewards' decisions and appeals. Everyone can read the cases.",
    "Alle saker": "All cases", "Sak": "Case", "Sak #": "Case #", "Sak #{}": "Case #{}", "Sak #{} · R{} {}": "Case #{} · R{} {}", "Protest #{}": "Protest #{}", "{} sak #{}": "{} case #{}",
    "Status": "Status", "Hendelse": "Incident", "Mot": "Against", "MOT": "AGAINST", "Protest av": "Protest by", "Protest mot": "Protest against",
    "Sendt inn": "Filed", "Sendt inn {}": "Filed {}", "Sendt inn av": "Filed by", "Til behandling": "Under review", "Under behandling": "Under review",
    "Avgjort": "Decided", "Lukket": "Closed", "Anket": "Appealed", "Avvist (ugyldig protest)": "Rejected (invalid protest)",
    "R{} {}{} · {} mot {}{}": "R{} {}{} · {} vs {}{}", "og": "and", "Frist:": "Deadline:", "Frist: {}": "Deadline: {}",
    "← Alle protester": "← All protests", "← Tilbake til sak #{}": "← Back to case #{}",
    "Hvem er du?": "Who are you?", "velg fører": "choose driver", "Velg…": "Choose…", "Velg hvem du er.": "Choose who you are.",
    "Velg løpsserien hendelsen skjedde i. Det finnes flere serier, så sjekk at du velger riktig.": "Choose the race series the incident happened in. There are several series, so make sure you choose the right one.",
    "Løpsserie": "Race series", "Velg løpet.": "Choose the race.", "Velg føreren du protesterer mot.": "Choose the driver you are protesting against.",
    "Kryss av minst én fører du protesterer mot.": "Tick at least one driver you are protesting against.",
    "Gjelder protesten flere førere?": "Does the protest concern several drivers?", "+ Legg til annen fører fra løpet…": "+ Add another driver from the race…",
    "Hendelsestype": "Incident type", "Beskrivelse": "Description", "Kort og saklig: hva skjedde, og hvem gjorde hva?": "Short and factual: what happened, and who did what?",
    "Hva du ser i videoen, og hvorfor": "What you see in the video, and why", "Skriv en tekst.": "Write a text.",
    "Video": "Video", "Video (valgfritt)": "Video (optional)", "Video{}": "Video{}", "Video ↗": "Video ↗", "Åpne videoen i ny fane ↗": "Open the video in a new tab ↗",
    "Lenke til YouTube, Streamable e.l.": "Link to YouTube, Streamable etc.", "Videolenken må begynne med https://": "The video link must start with https://",
    "Lenke til en video som kan spilles av (YouTube, Streamable, Google Drive), ikke en iRacing-replayfil. Sett delingen til «alle med lenken».": "A link to a playable video (YouTube, Streamable, Google Drive), not an iRacing replay file. Set sharing to “anyone with the link”.",
    "YouTube: lim inn lenken med tidsstempel": "YouTube: paste the link with a timestamp",
    ", så starter videoen der hendelsen skjer. Sett videoen på pause der hendelsen begynner, høyreklikk og velg «Kopier videonettadressen ved gjeldende tidspunkt», eller trykk Del og kryss av for «Start ved». Lenken ender da med for eksempel": ", so the video starts where the incident happens. Pause the video where the incident begins, right-click and choose “Copy video URL at current time”, or click Share and tick “Start at”. The link then ends with for example",
    "Runde og replay-tid finner du i iRacing-replayen (klokken nederst).": "You find the lap and replay time in the iRacing replay (the clock at the bottom).",
    "Replay-tid (valgfritt)": "Replay time (optional)", "Påkrevd": "Required", "Valgfri": "Optional", "f.eks. 12": "e.g. 12",
    "Protester igjen i runden:": "Protests left this round:", "Protester igjen i runden: {}": "Protests left this round: {}", "({} har {} igjen i runden)": "({} has {} left this round)",
    "Du trenger ikke å logge inn. En protest eller anke koster én av førerens {} protester for runden. Svar på en sak teller ikke som protest. En protest som fører fram, gis tilbake. Video legges ved som lenke (YouTube, Streamable, Google Drive e.l.).": "You do not need to log in. A protest or appeal costs one of the driver's {} protests for the round. A reply to a case does not count as a protest. A protest that is upheld is given back. Video is attached as a link (YouTube, Streamable, Google Drive etc.).",
    "Du trenger ikke å logge inn. En protest eller anke koster én av førerens {} protester for runden. Svar på en sak teller ikke som protest. En protest som fører fram, gis tilbake. Video legges ved som lenke (YouTube, Streamable, Google Drive e.l.) eller lastes opp som fil.": "You do not need to log in. A protest or appeal costs one of the driver's {} protests for the round. A reply to a case does not count as a protest. A protest that is upheld is given back. Video is attached as a link (YouTube, Streamable, Google Drive etc.) or uploaded as a file.",
    "Hver fører har {} protester per runde. En protest som fører fram, gis tilbake.": "Each driver has {} protests per round. A protest that is upheld is given back.",
    "Protesten er sendt inn som sak #{}.": "The protest has been filed as case #{}.", "Protesten er sendt inn som sak #{}": "The protest has been filed as case #{}",
    "Protestfristen er ikke ute ennå.": "The protest deadline has not passed yet.",
    "Stewardenes avgjørelse": "Stewards' decision", "Avgjørelse": "Decision", "Avgjørelse (anket)": "Decision (appealed)", "Utfall": "Outcome", "Regel": "Rule", "Regel{}": "Rule{}",
    "Begrunnelse": "Reasoning", "Protesten førte fram": "Protest upheld", "Protesten førte ikke fram": "Protest not upheld", "Protesten ble avvist": "The protest was rejected",
    "Ingen videre handling": "No further action", "Anken førte fram": "Appeal upheld", "Protest gitt tilbake": "Protest given back", "(protesten gis tilbake)": "(the protest is given back)",
    "Sakshistorikk": "Case history", "Protest sendt inn": "Protest filed", "Anke sendt inn": "Appeal filed", "Avgjørelse publisert": "Decision published",
    "Saken er gjenåpnet": "The case has been reopened", "Saken er lukket": "The case has been closed", "Svar / nytt bevis": "Reply / new evidence",
    "Vurdering lagt inn": "Assessment added", "Utkast til avgjørelse lagret": "Draft decision saved", "Race Control": "Race Control", "Stewards": "Stewards", "Arrangøren": "The organiser",
    "Anke avgjørelsen": "Appeal the decision", "Send anke": "Send appeal", "Anken er sendt inn.": "The appeal has been filed.",
    "Ankefrist: {}. En anke koster én protest, og gis tilbake hvis den fører fram.": "Appeal deadline: {}. An appeal costs one protest, and is given back if it is upheld.",
    "Ankefristen gikk ut {}.": "The appeal deadline passed {}.",
    "Svarfrist:": "Reply deadline:", "Svarfrist: {}": "Reply deadline: {}", "Svarfristen gikk ut {}.": "The reply deadline passed {}.", "Gjelder:": "Applies to:",
    "Svarfristen gikk ut {}. Svar og bevis tas fortsatt imot til saken er avgjort.": "The reply deadline passed {}. Replies and evidence are still accepted until the case is decided.",
    "Send inn din versjon med «Legg til svar / bevis». Der kan du også legge ved video.": "Send your side of the story with “Add reply / evidence”. You can also attach video there.",
    "Vis gjerne hendelsen fra flere kameravinkler": "Please show the incident from several camera angles",
    "Ta med både din egen bil og den eller de andre bilene som var involvert. Da blir det lettere for stewards å avgjøre saken.": "Include both your own car and the other car or cars involved. It makes it easier for the stewards to decide the case.",
    "Hvert svar har plass til én video. Klipp vinklene sammen til én video, eller send ett svar per video.": "Each reply has room for one video. Combine the angles into one video, or send one reply per video.",
    "Det er plass til én video her. Klipp vinklene sammen til én video, eller legg til flere etterpå med «Legg til svar / bevis» i saken.": "There is room for one video here. Combine the angles into one video, or add more afterwards with “Add reply / evidence” in the case.",
    "Har svart:": "Has replied:", "Har ikke svart:": "Has not replied:", "Svarfristen er ikke ute": "The reply deadline has not passed", "Mangler svar": "No reply",
    "Svarfristen er ikke ute, og ikke alle har svart. Vil du publisere avgjørelsen likevel?": "The reply deadline has not passed, and not everyone has replied. Publish the decision anyway?",
    "Discord-varsler": "Discord notifications", "Varsler er på": "Notifications are on", "Send testmelding": "Send test message", "Slå av varsler": "Turn off notifications", "Slå av varsler?": "Turn off notifications?", "Slå av": "Turn off", "Slå på varsler": "Turn on notifications",
    "Webhook-adresse": "Webhook URL", "Henter…": "Loading…", "Discord-ID": "Discord ID",
    "Kunne ikke hente Discord-oppsettet. Last siden på nytt.": "Could not load the Discord setup. Reload the page.",
    "Discord-varsler er ikke satt opp i databasen ennå. Kjør": "Discord notifications are not set up in the database yet. Run",
    "I Discord: Rediger kanal → Integrasjoner → Webhooks → Ny webhook → Kopier URL. Den som har adressen, kan poste i kanalen, så ikke del den. Bare arrangører kan lese den her.": "In Discord: Edit Channel → Integrations → Webhooks → New Webhook → Copy Webhook URL. Anyone with the URL can post in the channel, so do not share it. Only organisers can read it here.",
    "Poster i Discord når en protest eller anke sendes inn. Lagres med en gang. Skjulte ligaer varsler ikke.": "Posts in Discord when a protest or appeal is filed. Saved immediately. Hidden leagues do not notify.",
    "Kanal for førerne": "Channel for drivers", "Kanal for stewards": "Channel for stewards", "Kanalen for stewards er ikke satt opp i databasen ennå. Kjør": "The channel for stewards is not set up in the database yet. Run",
    "Tagger motparten og ber om svar innen svarfristen. Legg inn Discord-ID under Førere for å tagge førerne.": "Tags the other party and asks for a reply before the reply deadline. Add Discord IDs under Drivers to tag the drivers.",
    "Får de samme varslene, uten tagging. Samme webhook kan brukes i alle ligaene.": "Gets the same notifications, without tagging. The same webhook can be used in all leagues.",
    "Denne webhooken er alt i bruk for den andre kanalen. Lag en ny webhook i riktig kanal.": "This webhook is already used for the other channel. Create a new webhook in the right channel.",
    "Førere med Discord-ID blir tagget når de får en protest mot seg. ID-en gjelder i alle ligaer, og bare arrangører ser den. Under «Førerdatabase» ser du alle førerne samlet.": "Drivers with a Discord ID are tagged when a protest is filed against them. The ID applies in all leagues, and only organisers can see it. Under “Driver database” you see all drivers in one place.",
    "Førerdatabase": "Driver database", "Denne ligaen": "This league", "Alle førere på tvers av ligaene.": "All drivers across the leagues.", "{} av {} førere har Discord-ID.": "{} of {} drivers have a Discord ID.",
    "Legg inn Discord-ID én gang per fører, så blir føreren tagget i protestvarsler i alle ligaer. Nye førere kommer hit automatisk ved import. Lagres med en gang, og bare arrangører ser ID-ene.": "Add the Discord ID once per driver, and the driver is tagged in protest notifications in all leagues. New drivers appear here automatically on import. Saved immediately, and only organisers can see the IDs.",
    "Slik finner du ID-en: slå på Utviklermodus i Discord (Innstillinger → Avansert), høyreklikk på føreren og velg «Kopier bruker-ID».": "To find the ID: turn on Developer Mode in Discord (Settings → Advanced), right-click the driver and choose “Copy User ID”.",
    "Vis bare førere uten Discord-ID": "Show only drivers without a Discord ID", "Alle førere har Discord-ID.": "All drivers have a Discord ID.", "Ingen treff.": "No matches.", "Samme ID som": "Same ID as", "Ingen liga": "No league", "Mangler": "Missing", "Ligaer": "Leagues",
    "Kunne ikke hente Discord-ID-ene. Sjekk at supabase/discord.sql er kjørt i Supabase, og last siden på nytt.": "Could not load the Discord IDs. Check that supabase/discord.sql has been run in Supabase, and reload the page.",
    "Kunne ikke hente førerne. Last siden på nytt.": "Could not load the drivers. Reload the page.",
    "Lim inn hele webhook-adressen fra Discord. Den begynner med https://discord.com/api/webhooks/": "Paste the full webhook URL from Discord. It starts with https://discord.com/api/webhooks/",
    "Discord-varsler er slått på. Send en testmelding for å sjekke.": "Discord notifications are on. Send a test message to check.", "Discord-varsler er slått av.": "Discord notifications are off.",
    "Testmeldingen er levert til Discord.": "The test message was delivered to Discord.",
    "Discord kjenner ikke webhooken. Den er trolig slettet. Slå av varsler og lim inn en ny adresse.": "Discord does not recognise the webhook. It has probably been deleted. Turn off notifications and paste a new URL.",
    "Fikk ikke bekreftet at meldingen kom fram. Se i Discord-kanalen, og prøv igjen om litt.": "Could not confirm that the message arrived. Check the Discord channel, and try again shortly.",
    "Discord-ID er et tall med 17–20 sifre, ikke brukernavnet.": "A Discord ID is a number with 17–20 digits, not the username.", "Discord-ID er lagret.": "The Discord ID has been saved.", "Discord-ID er fjernet.": "The Discord ID has been removed.",
    "Vent": "Wait", "Publiser likevel": "Publish anyway", "Ingen frist": "No deadline", "Svarfrist etter innsendt protest": "Reply deadline after protest is filed",
    "Svarfristen er tiden den det protesteres mot har til å svare og legge ved bevis. Svar tas imot til saken er avgjort, også etter fristen. Stewards får en advarsel hvis de avgjør saken før fristen er ute og noen ikke har svart. Ved anke regnes fristen fra anken.": "The reply deadline is the time the protested driver has to reply and attach evidence. Replies are accepted until the case is decided, also after the deadline. Stewards get a warning if they decide the case before the deadline while someone has not replied. For an appeal, the deadline is counted from the appeal.",
    "Legg til svar / bevis": "Add reply / evidence", "Legg til svar eller bevis": "Add a reply or evidence", "Svaret er sendt til stewards.": "The reply has been sent to the stewards.",
    "Svaret vises for alle i sakshistorikken.": "The reply is shown to everyone in the case history.", "Bare førerne i saken kan svare eller anke.": "Only the drivers in the case can reply or appeal.",
    "{} Bare førerne i saken kan svare eller anke.": "{} Only the drivers in the case can reply or appeal.",
    "Nei, ikke mens saken er åpen": "No, not while the case is open", "den som anket": "the appellant",
    "Protestsystemet er ikke satt opp i databasen ennå. Kjør": "The protest system is not set up in the database yet. Run",
    "i Supabase (SQL Editor → New query → lim inn → Run), og last siden på nytt.": "in Supabase (SQL Editor → New query → paste → Run), and reload the page.",
    "i Supabase og last siden på nytt.": "in Supabase and reload the page.",
    "Kontakt / dytting": "Contact / pushing", "Blokkering": "Blocking", "Utrygg retur til banen": "Unsafe rejoin", "Ignorerte blått flagg": "Ignored blue flag",
    "Kutting / banegrenser": "Cutting / track limits", "Usportslig oppførsel": "Unsporting behaviour", "Annet": "Other", "99 Annet": "99 Other",

    // ---- steward
    "Behandle saken": "Handle the case", "Avgjør sak": "Decide case", "Avgjør": "Decide", "Endre avgjørelse": "Change decision", "Publiser avgjørelse": "Publish decision",
    "Lagre utkast": "Save draft", "Utkastet er lagret. Det er ikke publisert.": "The draft has been saved. It has not been published.",
    "Avgjørelsen er publisert.": "The decision has been published.", "Saken er gjenåpnet.": "The case has been reopened.", "Saken er lukket.": "The case has been closed.",
    "Saken er merket som under behandling.": "The case has been marked as under review.", "Saken er slettet.": "The case has been deleted.",
    "Behandle anke i": "Handle appeal in", "Stewardenes vurderinger": "Stewards' assessments", "Min vurdering": "My assessment", "Endre min vurdering": "Change my assessment",
    "Lagre vurdering": "Save assessment", "Vurdering": "Assessment", "Ingen vurderinger ennå.": "No assessments yet.",
    "Vurderingen er lagret. Bare stewards ser den.": "The assessment has been saved. Only stewards see it.",
    "Bare stewards ser vurderingene. Du kan endre din senere. Saken avgjøres med «Avgjør sak».": "Only stewards see the assessments. You can change yours later. The case is decided with “Decide case”.",
    "Forslag til utfall": "Suggested outcome", "Velg forslag til utfall.": "Choose a suggested outcome.", "Forslag til straff (valgfritt)": "Suggested penalty (optional)",
    "F.eks. 5 sekunder, eller 3 poeng": "E.g. 5 seconds, or 3 points",
    "Bare stewards": "Stewards only", "Bare stewards ser dette.": "Only stewards see this.", "Internt notat (bare stewards, publiseres ikke)": "Internal note (stewards only, not published)",
    "Til de andre stewardene, f.eks. hva som gjenstår før saken kan publiseres": "For the other stewards, e.g. what remains before the case can be published",
    "Begrunnelse (vises offentlig)": "Reasoning (shown publicly)", "Velg regel…": "Choose rule…", "Velg hvilken regel som er brutt.": "Choose which rule was broken.",
    "Beskriv regelen eller punktet i regelheftet": "Describe the rule or the section of the rulebook", "Skriv hvilken regel det gjelder under «99 Annet».": "Write which rule it concerns under “99 Other”.",
    "Kryss av hvem avgjørelsen gjelder.": "Tick who the decision applies to.", "(kryss av, lik avgjørelse for alle som krysses av)": "(tick; the same decision for everyone ticked)",
    "Effekt": "Effect", "Ingen endring": "No change", "Ingen endring i resultatet.": "No change in the result.", "Forhåndsvisning av effekten": "Preview of the effect",
    "Poeng som trekkes": "Points deducted", "Sekunder lagt til løpstiden": "Seconds added to the race time", "DSQ fra løpet": "DSQ from the race", "Diskvalifisert fra løpet": "Disqualified from the race",
    "poeng trekk": "points deduction", "sekunder tidsstraff": "seconds time penalty",
    "DSQ gir 0 poeng i løpet, så poengtrekk og tidsstraff kan ikke kombineres med den.": "DSQ gives 0 points in the race, so points deductions and time penalties cannot be combined with it.",
    "Velg minst én straff med et tall over 0.": "Choose at least one penalty with a number above 0.",
    "Ja, R{} {} – resultater og standings er oppdatert": "Yes, R{} {} – results and standings are updated",
    "Utfall for innsender": "Outcome for the filer", "For spam eller feil innsending": "For spam or incorrect submissions",
    "«Lagre utkast» lagrer forslaget med ditt navn, slik at andre stewards kan se og endre det. Det er ingen frist for å publisere.": "“Save draft” saves the proposal with your name, so other stewards can see and change it. There is no deadline for publishing.",
    "Velg hvem protesten er fra under «Protest av».": "Choose who the protest is from under “Protest by”.",
    "Arrangør / steward": "Organiser / steward",

    // ---- import
    "Importer løp": "Import race", "Slipp resultatfilen her": "Drop the result file here", "eller klikk for å velge fil (.csv eller .json)": "or click to choose a file (.csv or .json)",
    "CSV fra iRaceControl eller iRacing, eller JSON fra iRacing.": "CSV from iRaceControl or iRacing, or JSON from iRacing.",
    "Lim inn tekst i stedet": "Paste text instead", "Skjul tekstfelt": "Hide text field", "Innlimt tekst": "Pasted text", "Velg en annen fil": "Choose another file",
    "Filen kunne ikke leses.": "The file could not be read.", "Kunne ikke lese filen.": "Could not read the file.",
    "Filen har {} løp. Velg hvilket som skal lagres": "The file has {} races. Choose which one to save",
    "{} har resultat fra før, som blir erstattet, og straffer som er satt nullstilles.": "{} already has a result, which will be replaced, and any penalties set will be reset.",
    "Filen har ingen «Car Class ID» med 1 eller 2. Divisjon hentes fra førerlisten, og nye førere legges i Div 1.": "The file has no “Car Class ID” with 1 or 2. Division is taken from the driver list, and new drivers are put in Div 1.",
    "Lagre som R{} {}": "Save as R{} {}", "{} som R{} {}": "{} as R{} {}", "Lagre alle": "Save all", "Lagre bare R": "Save only R",
    "Lagret. Filen har også": "Saved. The file also has", ", velg løp og lagre det også.": ", choose the race and save it too.", "løp er lagret for runde": "races are saved for round",
    "Lagret. {} resultat(er) hører til runder eller løp som er fjernet og vises ikke lenger.": "Saved. {} result(s) belong to rounds or races that have been removed and are no longer shown.",
    "Fant ikke kolonnen «Fin Pos». Velg en resultatfil eksportert fra iRaceControl eller iRacing.": "Could not find the column “Fin Pos”. Choose a result file exported from iRaceControl or iRacing.",
    "Fant ikke kolonnen «Name» i filen.": "Could not find the column “Name” in the file.", "Fant ingen resultatrader under overskriftene.": "No result rows were found under the headers.",
    "Fant ingen førere i løpsøkten i JSON-filen.": "No drivers were found in the race session in the JSON file.", "Fant ikke løpet.": "The race was not found.",
    "økt": "session", "Økt": "Session", "ny": "new",

    // ---- førere
    "{} førere · {} i {}. Nye førere legges til automatisk ved import.": "{} drivers · {} in {}. New drivers are added automatically on import.",
    "{} førere · {} i {}{}": "{} drivers · {} in {}{}", "Søk etter fører": "Search for driver", "Legg til fører": "Add driver", "Navn": "Name", "navn": "name",
    "Navn, slik det står i iRacing": "Name, as it appears in iRacing", "Bilnummer": "Car number", "Løp:": "Races:",
    "Føreren er lagt til.": "The driver has been added.", "Føreren er slettet.": "The driver has been deleted.", "Alle førerne er slettet.": "All drivers have been deleted.", "Slett alle førere": "Delete all drivers", "Slett alle": "Delete all",
    "Slette alle {} førerne i denne ligaen? Resultatene beholdes.": "Delete all {} drivers in this league? Results are kept.", "Føreren finnes allerede.": "The driver already exists.",
    "Slett {}": "Delete {}",

    // ---- oppsett liga
    "Gjelder «{}». Endringer lagres når du trykker «Lagre oppsett». Arrangører, stewards og passord finner du under Admin.": "Applies to “{}”. Changes are saved when you click “Save setup”. Organisers, stewards and passwords are under Admin.",
    "Lagre oppsett": "Save setup", "Oppsettet er lagret.": "The setup has been saved.", "Serien": "Series", "Serien må ha et navn.": "The series must have a name.",
    "Navn (brukes i overskriftene på PDF og bilder)": "Name (used in the headings on PDFs and images)",
    "Aktiv: synlig for alle": "Active: visible to everyone", "Testmiljø for stewards": "Test environment for stewards",
    "Stewards ser ligaen og kan prøve protestsystemet i den. Ta bort haken for skjulte ligaer som bare skal ligge som historikk.": "Stewards can see the league and try out the protest system in it. Untick it for hidden leagues that are only kept as history.",
    "Ta bort haken for å skjule ligaen for alle andre enn arrangører, f.eks. mens den settes opp eller etter sesongen. Historikken beholdes.": "Untick to hide the league from everyone except organisers, e.g. while it is being set up or after the season. The history is kept.",
    "Bytt logo": "Change logo", "Bildet kunne ikke leses.": "The image could not be read.",
    "Lenker til ligaen": "Links to the league", "Lenkenavn (små bokstaver, tall og bindestrek)": "Link name (lowercase letters, digits and hyphens)",
    "Del disse lenkene, så åpnes riktig liga direkte uten nedtrekksmenyen. Adresselinjen viser også alltid lenken til det du ser på.": "Share these links to open the right league directly without the drop-down menu. The address bar also always shows the link to what you are looking at.",
    "Endrer du lenkenavnet, slutter de gamle lenkene å virke når du trykker «Lagre oppsett». Står feltet tomt, lages lenkenavnet av navnet på serien.": "If you change the link name, the old links stop working when you click “Save setup”. If the field is empty, the link name is made from the series name.",
    "Lenken er kopiert.": "The link has been copied.", "Kunne ikke kopiere. Merk lenken og kopier den selv.": "Could not copy. Select the link and copy it yourself.",
    "Bane": "Track", "Dato": "Date", "Session start": "Session start", "Løpsstart": "Race start", "Bane runde {}": "Track round {}", "Dato runde {}": "Date round {}",
    "Session start runde {}": "Session start round {}", "Løpsstart runde {}": "Race start round {}", "Antall runder": "Number of rounds",
    "Banen for runde {} settes til «{}».": "The track for round {} is set to “{}”.",
    "(legg inn Raceday-programmet, ellers brukes løpsstart)": "(enter the Raceday programme, otherwise race start is used)",
    "+ Legg til økt": "+ Add session", "Varighet i minutter": "Duration in minutes", "Info, f.eks. Reverse top 8": "Info, e.g. Reverse top 8",
    "Løp per runde": "Races per round", "Kort navn": "Short name", "Kort navn vises i kolonnene i standings.": "The short name is shown in the standings columns.", "+ Legg til løp": "+ Add race",
    "Poeng og visning": "Points and display", "Poengskala fra 1. plass og nedover, skilt med komma": "Points scale from 1st place downwards, separated by commas",
    "Poengskalaen er tom. Skriv inn poeng skilt med komma.": "The points scale is empty. Enter points separated by commas.",
    "Tellende løp (0 = alle teller)": "Counting races (0 = all count)", "Stil på standings": "Standings style",
    "A: Linjer mellom runder": "A: Lines between rounds", "B: Annenhver runde med farge": "B: Alternate rounds coloured", "C: Farge, uthevet total og faste navn": "C: Colour, bold total and fixed names",
    "Gjelder bare tabellen på nettsiden, ikke eksportene. A: tydelig linje mellom hver runde og stiplet linje mellom løpene. B: hver andre runde får svak farge. C: som B, med uthevet total, og plass og navn står fast når man blar sidelengs.": "Only applies to the table on the website, not the exports. A: clear line between each round and a dashed line between races. B: every other round gets a light colour. C: like B, with a bold total, and position and name stay fixed when scrolling sideways.",
    "Farger på eksport (PDF, PNG, Excel)": "Export colours (PDF, PNG, Excel)",
    "Divisjoner": "Divisions", "Egen tabell for Division 2": "Separate table for Division 2", "Navn på divisjonen": "Division name",
    "Egen poengfordeling: beste Div 2-fører får {} poeng": "Separate points: the best Div 2 driver gets {} points",
    "Divisjon hentes fra «Car Class ID» i resultatfilen når den finnes (1 = Div 1, 2 = Div 2). Ellers brukes divisjonen i førerlisten.": "Division is taken from “Car Class ID” in the result file when present (1 = Div 1, 2 = Div 2). Otherwise the division in the driver list is used.",
    "Bonuspoeng for fast bil": "Bonus points for a fixed car", "Én gang, når sesongen er ferdig": "Once, when the season is over", "Per runde": "Per round", "Per løp": "Per race",
    "Bonusen gis én gang, når alle løp i sesongen er importert, til førere som har brukt samme bil i alle løp de kjørte. Bilen i førerens første løp er den faste bilen. Å stå over løp gjør ikke noe, men den som bytter bil, mister bonusen. Med minste antall løp må føreren også ha kjørt minst så mange løp. Den som ikke lenger kan nå det, mister bonusen. Standings viser etter hvert løp hvem som ligger an og hvem som har mistet den. Bonusen legges til totalen i standings og eksportene. Per runde eller per løp: bonusen gis for hver runde eller hvert løp man kjører, fra og med andre runde man kjører (heat i første runde gir ikke bonus), og halveres i løp med halve poeng. Bytter man bil, mister man all bonus.": "The bonus is given once, when all races of the season have been imported, to drivers who used the same car in every race they drove. The car in the driver's first race is the fixed car. Skipping races does not matter, but switching car loses the bonus. With a minimum number of races, the driver must also have driven at least that many races. Anyone who can no longer reach it loses the bonus. Standings show after each race who is on track and who has lost it. The bonus is added to the total in standings and exports. Per round or per race: the bonus is given for each round or race driven, from the second round driven (the heat in the first round gives no bonus), and halved in races with half points. Switching car loses all bonus.",
    "Ta imot protester i denne ligaen": "Accept protests in this league", "Protester per fører per runde": "Protests per driver per round",
    "Protestfrist etter løpsslutt": "Protest deadline after race end", "Ankefrist etter avgjørelse": "Appeal deadline after decision",
    "Hendelsestyper (én per linje)": "Incident types (one per line)", "Regler": "Rules", "Regler (én per linje)": "Rules (one per line)",
    "Reglene stewards velger mellom når de avgjør en sak. Én regel per linje, med nummer og navn fra regelheftet, for eksempel «3.4 Overtaking». «{}» kommer alltid nederst i listen, og da skriver stewarden selv hvilken regel det gjelder.": "The rules stewards choose from when deciding a case. One rule per line, with number and name from the rulebook, for example “3.4 Overtaking”. “{}” always comes at the bottom of the list, and the steward then writes which rule it concerns.",
    "Fristen regnes fra løpsslutt: session start + hele Raceday-programmet (uten program: løpsstart). Uten klokkeslett regnes den fra midnatt etter datoen. Runder uten dato har ingen frist.": "The deadline is counted from race end: session start + the whole Raceday programme (without a programme: race start). Without a time it is counted from midnight after the date. Rounds without a date have no deadline.",
    "Slå det på under Oppsett → Protester.": "Turn it on under Setup → Protests.",
    "Faresone": "Danger zone", "Slett liga": "Delete league", "Ligaen er slettet.": "The league has been deleted.",
    "Sletter oppsett, førere og alle resultater for «{}» for alle i gruppa.": "Deletes the setup, drivers and all results for “{}” for everyone.",
    "Lenkenavnet «{}» brukes allerede av «{}». Velg et annet lenkenavn.": "The link name “{}” is already used by “{}”. Choose another link name.",

    // ---- admin
    "Brukere og tilganger. Gjelder alle ligaer, og lagres med en gang.": "Users and access. Applies to all leagues, and is saved immediately.",
    "Arrangører": "Organisers", "Disse kan logge inn og importere, redigere og slette i alle ligaer.": "These can log in and import, edit and delete in all leagues.",
    "Stewards kan behandle og avgjøre protester, men ikke endre oppsett eller importere resultater. Arrangører kan også avgjøre protester.": "Stewards can handle and decide protests, but cannot change setup or import results. Organisers can also decide protests.",
    "Stewards krever protestsystemet. Kjør": "Stewards require the protest system. Run",
    "e-post til ny arrangør": "email of new organiser", "e-post til ny steward": "email of new steward", "ingen konto": "no account", "en steward": "a steward",
    "Arrangøren er fjernet.": "The organiser has been removed.", "Stewarden er fjernet.": "The steward has been removed.", "Navnet er lagret.": "The name has been saved.", "Navn på {}": "Name of {}",
    "Passord for brukere": "User passwords", "Send lenke eller sett passord": "Send a link or set a password", "Midlertidig passord (minst 8 tegn)": "Temporary password (at least 8 characters)",
    "Lag forslag": "Suggest one", "Sett passordet": "Set the password", "Kopier innlogging": "Copy login", "Innloggingen er kopiert.": "The login has been copied.",
    "Kunne ikke kopiere. Merk passordet og kopier det selv.": "Could not copy. Select the password and copy it yourself.",
    "Passordet er satt. Gi det til personen.": "The password has been set. Give it to the person.", "Kontoen er opprettet med passordet. Gi det til personen.": "The account has been created with the password. Give it to the person.",
    "Passordet må ha minst 8 tegn. Trykk «Lag forslag» for et tilfeldig passord.": "The password must have at least 8 characters. Click “Suggest one” for a random password.",
    "Lenken er sendt til": "The link has been sent to", "Kontoen til": "The account of", "er opprettet. Passord:": "has been created. Password:",
    "har ingen konto ennå, så ingen e-post kan sendes. Lag et passord og trykk «Sett passordet», så opprettes kontoen.": "has no account yet, so no email can be sent. Create a password and click “Set the password”, and the account is created.",
    "er lagt til, og kontoen er opprettet.": "has been added, and the account has been created.", "er lagt til, men kontoen kunne ikke opprettes:": "has been added, but the account could not be created:",
    "er lagt til. Personen har konto fra før og logger inn med sitt vanlige passord.": "has been added. The person already has an account and logs in with their usual password.",
    "Kan ikke logge inn ennå. Trykk «Passord» og «Sett passordet» for å lage kontoen.": "Cannot log in yet. Click “Password” and “Set the password” to create the account.",
    "Gi e-post og passord til personen, f.eks. på Discord. Passordet vises bare nå. Personen kan bytte det etter innlogging ved å trykke på e-postadressen sin øverst.": "Give the email and password to the person, e.g. on Discord. The password is only shown now. The person can change it after logging in by clicking their email address at the top.",
    "Lag konto til en ny arrangør eller steward, eller hjelp en som har glemt passordet. «Sett passordet» lager kontoen hvis den ikke finnes, og du gir passordet til personen. «Send lenke» virker bare for en konto som finnes.": "Create an account for a new organiser or steward, or help someone who has forgotten their password. “Set the password” creates the account if it does not exist, and you give the password to the person. “Send link” only works for an existing account.",
    "De som er merket «ingen konto» kan ikke logge inn ennå, og får ingen e-post. Trykk «Passord», lag et passord og trykk «Sett passordet». Da opprettes kontoen, og du gir passordet til personen.": "Those marked “no account” cannot log in yet and get no email. Click “Password”, create a password and click “Set the password”. The account is then created, and you give the password to the person.",
    "Supabase sender bare noen få e-poster i timen med den innebygde e-posttjenesten, og e-posten kommer ikke alltid fram. Med midlertidig passord kan personen logge inn med en gang, og bytte passord ved å trykke på e-postadressen sin øverst.": "Supabase only sends a few emails per hour with the built-in email service, and the email does not always arrive. With a temporary password the person can log in at once, and change the password by clicking their email address at the top.",
    "«Legg til» lager også kontoen med et tilfeldig passord, som du gir til personen. Har personen konto fra før, beholdes passordet. Det sendes ingen e-post.": "“Add” also creates the account with a random password, which you give to the person. If the person already has an account, the password is kept. No email is sent.",
    "«Legg til» lager også kontoen med et tilfeldig passord, som du gir til stewarden. Har personen konto fra før, beholdes passordet. Førere sender inn protester uten å logge inn.": "“Add” also creates the account with a random password, which you give to the steward. If the person already has an account, the password is kept. Drivers file protests without logging in.",

    // ---- funnet ved test
    "Fant ingen liga som heter «{}». Viser {}.": "No league called “{}” was found. Showing {}.",
    "Importer første løp": "Import the first race",
    "· alle løp teller{}": "· all races count{}", "· beste {} teller{}": "· best {} count{}",
    "· {} bonuspoeng {} for samme bil i alle løp man kjører{}": "· {} bonus points {} for the same car in every race driven{}",
    "· {} bonuspoeng for samme bil i alle løp man kjører{}": "· {} bonus points for the same car in every race driven{}",
    "{} protester er til behandling (": "{} protests are under review (", "1 protest er til behandling (": "1 protest is under review (",
    "). Standings blir endelige når sakene er avgjort.": "). Standings become final when the cases are decided.",
    "{} protester er til behandling i dette løpet:": "{} protests are under review in this race:", "1 protest er til behandling i dette løpet:": "1 protest is under review in this race:",
    ". Plasseringer og poeng kan endres.": ". Positions and points may change.", "Protestfrist: {}": "Protest deadline: {}",
    "3. plass i løpet{}": "3rd place in the race{}", "3. plass i løpet": "3rd place in the race", "1. plass": "1st place", "2. plass": "2nd place", "3. plass": "3rd place",
    "ikke tellende": "not counting", "· {} ikke tellende": "· {} not counting",
    "poeng endret av straff (trykk for sak) ·": "points changed by penalty (click for case) ·", "· poeng endret av straff (trykk for sak) ·": "· points changed by penalty (click for case) ·",
    "protest til behandling · Fast bil:": "protest under review · Fixed car:", "protest til behandling": "protest under review", "· Fast bil:": "· Fixed car:", "Fast bil": "Fixed car", "Fast bil:": "Fixed car:",
    "samme bil i alle løp så langt,": "same car in all races so far,", "Mistet": "Lost",
    "byttet bil (hold over eller trykk for å se hvorfor)": "switched car (hover or click to see why)",
    "Diskvalifisert": "Disqualified", "Diskvalifisert, 0 poeng": "Disqualified, 0 points", "{} poeng": "{} points", "{}. → {}. plass · {} poeng": "P{} → P{} · {} points",
    "· løpsstart": "· race start", "Klubb": "Club",
    "Protester for R{} {} kan sendes inn til": "Protests for R{} {} can be filed until", "Fristen for R{} {} gikk ut {}.": "The deadline for R{} {} passed {}.",
    "Fristen for R{} {} gikk ut {}. Hver fører har {} protester per runde. En protest som fører fram, gis tilbake.": "The deadline for R{} {} passed {}. Each driver has {} protests per round. A protest that is upheld is given back.",
    ". Hver fører har {} protester per runde. En protest som fører fram, gis tilbake.": ". Each driver has {} protests per round. A protest that is upheld is given back.",
    "Protester sendes inn senest {} timer etter løpsslutt. Hver fører har {} protester per runde. En protest som fører fram, gis tilbake.": "Protests must be filed no later than {} hours after the race ends. Each driver has {} protests per round. A protest that is upheld is given back.",
    "Venter på avgjørelse eller ankebehandling": "Awaiting decision or appeal handling",
    "Denne løpsserien tar ikke imot nye protester.": "This race series does not accept new protests.",
    "Ingen førere ennå": "No drivers yet", "Importer et løp, så legges førerne inn her automatisk.": "Import a race and the drivers are added here automatically.",
    "Løp {}": "Race {}",
    "R{} {} · {} – ikke kjørt": "R{} {} · {} – not run", "R{} {} · Samlet": "R{} {} · Combined", "Forrige løp": "Previous race", "Neste løp": "Next race",
    "Bak": "Behind", "Poeng bak lederen": "Points behind the leader", "Ingen løp kjørt.": "No races driven.",
    "Trykk på en fører for poeng i hver runde, straffer og fast bil. Velg «Full» for hele tabellen.": "Click a driver for points in each round, penalties and fixed car. Choose “Full” for the whole table.",
    "Kompakt viser plass, fører, avstand og poeng. Trykk på en fører for detaljer": "Compact shows position, driver, gap and points. Click a driver for details",
    "Full": "Full", "Kompakt": "Compact", "Kompakt viser bare plass, fører, gap og poeng": "Compact shows only position, driver, gap and points",
    "Samlet": "Combined", "Alle løpene i runden samlet": "All races in the round combined", "Vinner av runden: {}": "Round winner: {}",
    "Poeng i hvert løp i runden, med straffer. Lik sum avgjøres av plassering i siste løp. Trykk på et løp over for hele resultatlisten.": "Points in each race of the round, including penalties. Ties are decided by the position in the last race. Click a race above for the full result list.",
    ", trenger {} til": ", needs {} more", "{}: mistet bonusen": "{}: lost the bonus",
    "{}: Byttet fra {} til {} i {}": "{}: Switched from {} to {} in {}", "{}: Kjørte {} løp, minst {} kreves ({} igjen)": "{}: Drove {} races, at least {} required ({} left)",
    "{}: Kjørte {} løp, minst {} kreves": "{}: Drove {} races, at least {} required",
    "Straff · {} og {}": "Penalty · {} and {}", "Avvist": "Rejected", "· {}": "· {}",
    "Poengtrekk": "Points deduction", "✓ Poengtrekk": "✓ Points deduction", "Tidsstraff": "Time penalty", "✓ Tidsstraff": "✓ Time penalty", "✓ DSQ fra løpet": "✓ DSQ from the race",
    "Ulik avgjørelse per fører": "Different decision per driver", "Avgjørelse per fører": "Decision per driver", "Ingen reaksjon": "No action",
    "Advarsel, ingen endring i resultatet.": "Warning, no change to the result.", "Ingen reaksjon for denne føreren.": "No action for this driver.",
    "Velg advarsel eller straff for minst én fører, eller velg «Ingen videre handling».": "Choose a warning or penalty for at least one driver, or choose “No further action”.",
    "Sekunder": "Seconds",
    "Hvem får straffen": "Who gets the penalty", "Hvem får advarselen": "Who gets the warning",
    "Hvem får straffen (kryss av, lik avgjørelse for alle som krysses av)": "Who gets the penalty (tick; the same decision for everyone ticked)",
    "Hvem får advarselen (kryss av, lik avgjørelse for alle som krysses av)": "Who gets the warning (tick; the same decision for everyone ticked)",
    "Straff (velg én eller flere)": "Penalty (choose one or more)", "Legg straffen inn i resultatet for R{} {}": "Apply the penalty to the result for R{} {}",
    "Resultatlisten og standings oppdateres når avgjørelsen publiseres, og straffen vises med lenke til saken.": "The results and standings are updated when the decision is published, and the penalty is shown with a link to the case.",
    "Protesten førte fram – gi protesten tilbake til {}": "Protest upheld – give the protest back to {}", "Anken førte fram – gi protesten tilbake til {}": "Appeal upheld – give the protest back to {}",
    "Regel (valgfritt)": "Rule (optional)", "Hvilken regel?": "Which rule?",
    "(har resultat)": "(has result)", "Beste": "Best", "Tekst": "Text", "ikke satt": "not set", "ingen grense eller frist for {}": "no limit or deadline for {}",
    "Løp: {}": "Races: {}", "· Sak #{}": "· Case #{}",
    "Ingen stewards har lagt inn vurdering ennå. Bruk «Behandle saken» først hvis flere skal uttale seg.": "No stewards have entered an assessment yet. Use “Handle the case” first if several should give their view.",
    "Anken førte fram – gi protesten tilbake til den som anket": "Appeal upheld – give the protest back to the appellant",
    "Ligaen er skjult.": "The league is hidden.",
    "Bare innloggede arrangører ser den, og stewards fordi den er testmiljø. Andre ser den ikke i menyen, og lenker til den virker ikke.": "Only logged-in organisers can see it, and stewards because it is a test environment. Others do not see it in the menu, and links to it do not work.",
    "Bare innloggede arrangører ser den. Andre ser den ikke i menyen, og lenker til den virker ikke.": "Only logged-in organisers can see it. Others do not see it in the menu, and links to it do not work.",
    "CSL (rød / grønn / blå)": "CSL (red / green / blue)", "GT4 (grønn / rød)": "GT4 (green / red)", "P-Cup (blå / lilla)": "P-Cup (blue / purple)", "Academy (grå / blå)": "Academy (grey / blue)",
    "CSL-logoen brukes": "The CSL logo is used", "Bruk CSL-logoen": "Use the CSL logo",
    "Kolonner: bane, dato,": "Columns: track, date,",
    ". Står løpsstart tom, hentes den fra Raceday-programmet (første Heat/Race/Feature) når du lagrer. Protestfristen regnes fra løpsslutt = session start + hele Raceday-programmet.": ". If race start is empty, it is taken from the Raceday programme (first Heat/Race/Feature) when you save. The protest deadline is counted from race end = session start + the whole Raceday programme.",
    ". Står løpsstart tom, hentes den fra Raceday-programmet (første Heat/Race/Feature) når du lagrer. Protestfristen regnes fra løpsslutt = session start + hele Raceday-programmet (legg inn Raceday-programmet, ellers brukes løpsstart).": ". If race start is empty, it is taken from the Raceday programme (first Heat/Race/Feature) when you save. The protest deadline is counted from race end = session start + the whole Raceday programme (enter the Raceday programme, otherwise race start is used).",
    "Forhåndsvisning (start {}):": "Preview (start {}):", "Kopier": "Copy", "Protestskjema": "Protest form",
    "Bonus gis": "Bonus given", "Bonuspoeng": "Bonus points", "Bonuspoeng per runde": "Bonus points per round", "Bonuspoeng per løp": "Bonus points per race",
    "Minste antall løp (0 = ingen grense)": "Minimum number of races (0 = no limit)",
    "{} timer": "{} hours", "1 uke": "1 week", "Sist i listen: {}": "Last in the list: {}", "Sist i listen:": "Last in the list:",
    "Protester for R{} {} kan sendes inn til {}.": "Protests for R{} {} can be filed until {}.",
    "Resultatet": "The result", "Slett resultat": "Delete result", "Slett sak": "Delete case", "Var du involvert i en hendelse?": "Were you involved in an incident?",
    "Henter…": "Loading…", "deg": "you", "(deg)": "(you)", "+ Send inn protest": "+ File a protest",
    "Sendt inn · {}": "Filed · {}", "Til behandling · {}": "Under review · {}", "Avgjort · {}": "Decided · {}", "Anket · {}": "Appealed · {}", "Lukket · {}": "Closed · {}",
    "Opprinnelig: {}": "Original: {}", "Ingen hendelser ennå.": "No events yet.",
    "«Behandle saken»: hver steward legger inn sin vurdering. «Avgjør sak»: når stewardene som skal uttale seg, har gjort det.": "“Handle the case”: each steward enters their assessment. “Decide case”: when the stewards who should give their view have done so.",
    "«Behandle saken»: hver steward legger inn sin vurdering. «Avgjør sak»: når stewardene som skal uttale seg, har gjort det. {}": "“Handle the case”: each steward enters their assessment. “Decide case”: when the stewards who should give their view have done so. {}",
    "Gjelder": "Applies to", "Lagt inn i resultat": "Applied to the result", "Lagt inn i resultatet": "Applied to the result", "{} (protesten gis tilbake)": "{} (the protest is given back)",
    "Lukk sak": "Close case", "Gjenåpne": "Reopen", "Gjenåpner du saken, tas straffen ut av resultatet til saken er avgjort på nytt.": "If you reopen the case, the penalty is removed from the result until the case is decided again.",
    "Protester: {}": "Protests: {}", "{} poeng trekk": "{} points deduction", "{} sekunder tidsstraff": "{} seconds time penalty",
    "Velg fører…": "Choose driver…", "Ditt bilnummer": "Your car number", "Protestert bilnummer": "Protested car number", "Nettside": "Website",
    "Protestfristen for dette løpet gikk ut {}.": "The protest deadline for this race passed {}.", "{} · importert {}": "{} · imported {}",
    "Ingen runder ennå": "No rounds yet", "Rundene legges inn under Oppsett liga.": "Rounds are entered under League setup.",
    "Runde {} {} har allerede et resultat. Det blir erstattet, og straffer som er satt nullstilles.": "Round {} {} already has a result. It will be replaced, and any penalties set will be reset.",
  };

  // Oppslag: eksakt tekst, ellers mønstre med {} (lengst først)
  const exact = new Map(), pats = [];
  const reEsc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
  for (const [k, v] of Object.entries(EN)) {
    if (k.includes("{}")) pats.push({ re: new RegExp("^" + k.split("{}").map(reEsc).join("([\\s\\S]*?)") + "$"), v, n: k.replace(/\{\}/g, "").length });
    else exact.set(k, v);
  }
  pats.sort((a, b) => b.n - a.n);
  const memo = new Map();
  function lookup(t, depth) {
    if (exact.has(t)) return exact.get(t);
    if (depth > 5) return null;
    const q = /^(\d+) av (\d+)$/.exec(t); if (q) return q[1] + " of " + q[2];
    const o = /^(\d+)\. plass$/.exec(t); if (o) { const n = +o[1], j = n % 10, k = n % 100; return n + (j === 1 && k !== 11 ? "st" : j === 2 && k !== 12 ? "nd" : j === 3 && k !== 13 ? "rd" : "th") + " place"; }
    for (const p of pats) {
      const m = p.re.exec(t); if (!m) continue;
      let i = 1; return p.v.replace(/\{\}/g, () => { const c = m[i++] || ""; const tc = c.trim() && lookup(c.trim(), depth + 1); return tc ? c.replace(c.trim(), tc) : c; });
    }
    return null;
  }
  const missing = new Set();
  function tr(s) {
    if (lang !== "en" || !s) return s;
    const t = s.replace(/\s+/g, " ").trim();
    if (!/[A-Za-zÆØÅæøå]/.test(t)) return s;
    let out = memo.get(t);
    if (out === undefined) {
      out = lookup(t, 0);
      if (out == null) missing.add(t);
      memo.set(t, out);
    }
    if (out == null) return s;
    const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
    return lead + out + trail;
  }

  const ATTRS = ["placeholder", "title", "aria-label"];
  const trA = (v) => (v.includes("\n") ? v.split("\n").map(tr).join("\n") : tr(v));
  const NOTR = "[data-notr],script,style";
  const skip = (el) => !el || (el.closest && el.closest(NOTR));
  function trAttrs(el) { for (const a of ATTRS) if (el.hasAttribute(a)) { const v = el.getAttribute(a), w = trA(v); if (w !== v) el.setAttribute(a, w); } }
  function trNode(n) {
    if (n.nodeType === 3) { const p = n.parentElement; if (skip(p) || (p && p.tagName === "TEXTAREA")) return; const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || skip(n)) return;
    trAttrs(n);
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: (x) => (x.nodeType === 1 && x.matches(NOTR) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    let x; while ((x = w.nextNode())) {
      if (x.nodeType === 1) trAttrs(x);
      else if (x.parentElement.tagName !== "TEXTAREA") { const v = tr(x.nodeValue); if (v !== x.nodeValue) x.nodeValue = v; }
    }
  }
  function start() {
    document.documentElement.lang = lang === "en" ? "en" : "nb";
    if (lang !== "en") return;
    trNode(document.body);
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === "characterData") trNode(m.target);
        else if (m.type === "attributes") trNode(m.target);
        else m.addedNodes.forEach(trNode);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  /** Bytter språk: lagrer valget og laster siden på nytt med ?lang= i adressen. */
  function set(l) {
    store.set(l);
    const u = new URL(location.href);
    if (l === "en") u.searchParams.set("lang", "en"); else u.searchParams.delete("lang");
    location.href = u.toString();
  }
  return {
    get lang() { return lang; }, tr, set, start, missing,
    locale: lang === "en" ? "en-GB" : "nb-NO",
    num: (s) => (lang === "en" ? String(s).replace(",", ".") : s),
  };
})();
if (typeof module !== "undefined") module.exports = I18N;
