/* Versjoner og release notes for CSL Resultater. Nyeste versjon øverst.
 * Ved hver oppdatering som publiseres: legg til en ny versjon øverst (1.2, 1.3 … ; 2.0 ved store endringer),
 * med dato og punkter på norsk (no) og engelsk (en). Vises i bjella øverst til høyre for arrangører og stewards. */
const RELEASES = [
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
