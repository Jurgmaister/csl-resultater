/* Versjoner og release notes for CSL Resultater. Nyeste versjon øverst.
 * Ved hver oppdatering som publiseres: legg til en ny versjon øverst (1.2, 1.3 … ; 2.0 ved store endringer),
 * med dato og punkter på norsk (no) og engelsk (en). Vises i bjella øverst til høyre for arrangører og stewards. */
const RELEASES = [
  {
    v: "1.16", date: "2026-12-30",
    no: ["Hall of Fame har fått sin egen adresse uten liga: resultater.nsrc.no/?side=hall-of-fame. Gamle lenker med liga virker fortsatt."],
    en: ["Hall of Fame now has its own address without a league: resultater.nsrc.no/?side=hall-of-fame. Old links with a league still work."],
  },
  {
    v: "1.15", date: "2026-12-30",
    no: ["Hall of Fame og Race podiums: velg «Topp 10» eller «Alle førere» ved siden av PDF, PNG og Excel, så filen blir lett å lese. Topp 10 er standard, og valget huskes i nettleseren. Deler flere 10.-plassen, blir alle med."],
    en: ["Hall of Fame and Race podiums: choose “Top 10” or “All drivers” next to PDF, PNG and Excel, so the file is easy to read. Top 10 is the default, and the choice is remembered in the browser. If several drivers share 10th place, all of them are included."],
  },
  {
    v: "1.14", date: "2026-12-30",
    no: ["Protester: svar som ble sendt inn før versjon 1.13, vises nå også for alle i sakshistorikken. Stewardenes vurderinger, utkast og interne notater er fortsatt skjult uten innlogging."],
    en: ["Protests: replies sent before version 1.13 are now also shown to everyone in the case history. The stewards’ assessments, drafts and internal notes are still hidden without logging in."],
  },
  {
    v: "1.13", date: "2026-12-30",
    no: ["Protester: svar og nye bevis fra førerne i en sak vises nå for alle i sakshistorikken, også uten innlogging. Svarskjemaet sier fra om det.",
      "Stewardenes vurderinger, utkast og interne notater er fortsatt skjult uten innlogging. Svar som ble sendt inn før denne oppdateringen, ses fortsatt bare av stewards."],
    en: ["Protests: replies and new evidence from the drivers in a case are now shown to everyone in the case history, also without logging in. The reply form says so.",
      "The stewards’ assessments, drafts and internal notes are still hidden without logging in. Replies sent before this update are still only seen by stewards."],
  },
  {
    v: "1.12", date: "2026-12-29",
    no: ["Protester: inntil fire videoer kan legges ved i samme protest, svar eller anke, som lenker eller filer om hverandre. Alle vises i saken.",
      "Grensen for opplastede filer er hevet fra 20 til 40 videoer i timen, på tvers av ligaene."],
    en: ["Protests: up to four videos can be attached to the same protest, reply or appeal, as links or files in any mix. All of them are shown in the case.",
      "The limit for uploaded files is raised from 20 to 40 videos per hour, across the leagues."],
  },
  {
    v: "1.11", date: "2026-12-29",
    no: ["Protester: førere som svarer på en protest, ser nå alltid valget «Last opp fil» for video. Før ble det ofte ikke vist når man åpnet saken og begynte å skrive.",
      "Protest- og svarskjemaet oppfordrer førerne til å vise hendelsen fra flere kameravinkler, både egen bil og de andre bilene som var involvert."],
    en: ["Protests: drivers replying to a protest now always see the “Upload file” option for video. Before, it was often not shown when you opened the case and started typing.",
      "The protest and reply forms encourage drivers to show the incident from several camera angles, both their own car and the other cars involved."],
  },
  {
    v: "1.10", date: "2026-12-28",
    no: ["Gap i resultatene er rettet for løp importert fra JSON. Avstandene ble lagt sammen nedover listen og ble altfor store. Løp som alt er importert, vises nå riktig uten ny import. Plasseringer og poeng er ikke endret. Bilder og PDF-er som er lastet ned tidligere, har fortsatt de gamle tidene."],
    en: ["Gaps in the results are fixed for races imported from JSON. The gaps were added together down the list and became far too big. Races already imported are now shown correctly without a new import. Positions and points are unchanged. Images and PDFs downloaded earlier still have the old times."],
  },
  {
    v: "1.9", date: "2026-12-28",
    no: ["Discord-varsler: hver liga kan nå også varsle i en egen kanal for stewards. Den får de samme varslene om protester og anker, uten tagging. Slås på under Oppsett liga → Discord-varsler."],
    en: ["Discord notifications: each league can now also notify a separate channel for stewards. It gets the same notifications about protests and appeals, without tagging. Turn it on under League setup → Discord notifications."],
  },
  {
    v: "1.8", date: "2026-12-28",
    no: [
      "Protester: video kan nå lastes opp som fil i tillegg til lenke, både i protester, svar og anker. MP4, MOV eller WebM, maks 50 MB per fil. Opplastede videoer spilles av rett i saken.",
      "Admin → Opplastede videoer: se hvor mye plass som er brukt (900 MB til sammen), og slett videoer i ferdige saker.",
      "Opplastede videoer eldre enn 14 dager slettes automatisk. Videoer i saker som ikke er ferdig behandlet, blir liggende til saken er ferdig.",
      "Oppsett liga → Protester: opplasting av fil kan slås av for ligaen. Lenker virker som før.",
      "Hall of Fame: tittelen, valgene, søket og eksportknappene står fast øverst når du blar (ikke på mobil).",
    ],
    en: [
      "Protests: video can now be uploaded as a file as well as linked, in protests, replies and appeals. MP4, MOV or WebM, max 50 MB per file. Uploaded videos play directly in the case.",
      "Admin → Uploaded videos: see how much space is used (900 MB in total), and delete videos in finished cases.",
      "Uploaded videos older than 14 days are deleted automatically. Videos in unfinished cases are kept until the case is finished.",
      "League setup → Protests: file upload can be turned off for the league. Links work as before.",
      "Hall of Fame: the title, view buttons, search and export buttons stay at the top when you scroll (not on phones).",
    ],
  },
  {
    v: "1.7", date: "2026-12-28",
    no: ["Overskriften i tabellene (plass, fører og så videre) står nå fast øverst når du blar nedover, i Hall of Fame, standings, resultater og førerlister."],
    en: ["The table header (position, driver and so on) now stays visible at the top when you scroll down, in Hall of Fame, standings, results and driver lists."],
  },
  {
    v: "1.6", date: "2026-12-28",
    no: [
      "Ny fane: Hall of Fame, med sammenlagtpall, Race podiums og alle sesonger siden 2015. Trykk på en fører eller en sesong for detaljer.",
      "Race podiums oppdateres når et løp importeres, med straffer fra protester. Når sesongen er ferdig, trykker en arrangør «Avslutt sesong» under Sesonger, og pallen kommer inn i Hall of Fame.",
      "Tidligere sesonger kan legges til fra JSON- eller CSV-filer, flere om gangen.",
      "Admin: velg om Hall of Fame skal vises for alle eller bare for arrangører. Oppsett liga: velg om ligaen skal telle.",
    ],
    en: [
      "New tab: Hall of Fame, with championship podiums, Race podiums and all seasons since 2015. Click a driver or a season for details.",
      "Race podiums update when a race is imported, including penalties from protests. When the season is over, an organiser clicks “Finish season” under Seasons, and the podium is added to the Hall of Fame.",
      "Past seasons can be added from JSON or CSV files, several at once.",
      "Admin: choose whether Hall of Fame is shown to everyone or only to organisers. League setup: choose whether the league counts.",
    ],
  },
  {
    v: "1.5", date: "2026-12-23",
    no: ["Førerdatabase: under Førere kan arrangører velge «Førerdatabase» og se alle førere fra alle ligaer samlet. Discord-ID legges inn én gang per fører og gjelder i alle ligaer. Listen kan filtreres på dem som mangler ID."],
    en: ["Driver database: under Drivers, organisers can choose “Driver database” to see all drivers from all leagues in one place. The Discord ID is added once per driver and applies in all leagues. The list can be filtered to those without an ID."],
  },
  {
    v: "1.4", date: "2026-12-23",
    no: [
      "Discord-varsler: ny protest eller anke kan postes automatisk i en Discord-kanal, med svarfrist og lenke til saken. Motparten blir bedt om å svare. Arrangører slår det på per liga under Oppsett liga.",
      "Førere: arrangører kan legge inn Discord-ID, så blir føreren tagget i varselet.",
    ],
    en: [
      "Discord notifications: a new protest or appeal can be posted automatically in a Discord channel, with the reply deadline and a link to the case. The other party is asked to reply. Organisers turn it on per league under League setup.",
      "Drivers: organisers can add a Discord ID, so the driver is tagged in the notification.",
    ],
  },
  {
    v: "1.3", date: "2026-12-23",
    no: [
      "Protester: ny svarfrist for den det protesteres mot, 24 timer etter innsending som standard. Fristen vises i saken. Svar og bevis tas imot til saken er avgjort, også etter fristen.",
      "Stewards ser hvem som har svart, og må bekrefte hvis de publiserer en avgjørelse før svarfristen er ute og noen ikke har svart.",
      "Oppsett liga: velg svarfrist (12 timer til 1 uke, eller ingen frist) under Protester.",
    ],
    en: [
      "Protests: new reply deadline for the protested driver, 24 hours after filing by default. The deadline is shown in the case. Replies and evidence are accepted until the case is decided, also after the deadline.",
      "Stewards see who has replied, and must confirm if they publish a decision before the reply deadline while someone has not replied.",
      "League setup: choose the reply deadline (12 hours to 1 week, or no deadline) under Protests.",
    ],
  },
  {
    v: "1.2", date: "2026-12-17",
    no: ["Førere: arrangører kan slette alle førerne i ligaen på én gang (f.eks. etter feil import). Må bekreftes, og resultatene beholdes."],
    en: ["Drivers: organisers can delete all drivers in the league at once (e.g. after a wrong import). Needs confirming, and results are kept."],
  },
  {
    v: "1.1", date: "2026-12-15",
    no: [
      "Protester mot flere førere: stewards kan krysse av for «Ulik avgjørelse per fører» og gi hver fører sin egen reaksjon (ingen, advarsel eller straff med egne tall). Regel og begrunnelse er felles for saken.",
      "Saken, resultatlisten, standings og oversikten over straffer viser avgjørelsen for hver fører.",
      "Versjonsnummer og «Hva er nytt» (denne bjella) for arrangører og stewards.",
    ],
    en: [
      "Protests against several drivers: stewards can tick “Different decision per driver” and give each driver their own outcome (none, warning or penalty with its own values). Rule and reasoning are shared for the case.",
      "The case, results, standings and the penalty overview show the decision for each driver.",
      "Version number and “What’s new” (this bell) for organisers and stewards.",
    ],
  },
  {
    v: "1.0", date: "2026-12-14",
    no: ["Nytt fargetema «Academy» (grå tittel, blå header, lyse og blå striper) for PDF, PNG og Excel. Velges under Oppsett liga → Farger på eksport."],
    en: ["New colour theme “Academy” (grey title, blue header, light and blue stripes) for PDF, PNG and Excel. Choose it under League setup → Export colours."],
  },
];
const APP_VERSION = RELEASES[0].v;
