// ─────────────────────────────────────────────────────────────
//  Réglages du bot. C'est le seul fichier à modifier.
//  Ne mets JAMAIS le token Discord ni la clé YouTube ici :
//  ils vont dans les « secrets » GitHub (voir README).
// ─────────────────────────────────────────────────────────────
export default {
  discord: {
    // Mode développeur Discord activé, puis clic droit > Copier l'identifiant
    serveur: "1464902764298764400",
    salonVideos: "1464905669688823992",
    salonTournois: "1464909851246461132",
    // Facultatif : identifiant d'un rôle à mentionner ("" = aucune mention)
    roleVideos: "",
    roleTournois: "", // tournois du coin
    roleDlcCcq: "", // DLC et CCQ
  },

  youtube: {
    // Formats acceptés : "@pseudo", lien de la chaîne avec @, ou identifiant "UC..."
    chaines: [
      "https://www.youtube.com/@BobaFettLorcana",
      "https://www.youtube.com/@TchitchaTCG",
      "https://www.youtube.com/@ZanSyedYT",
      "https://www.youtube.com/@gaetan_call",
      "https://www.youtube.com/@24kLorcana",
      "https://www.youtube.com/@DanArnoldLorcana",
    ],
    inclureShorts: false,
  },

  tournois: {
    // Centre de la recherche : Antibes (06)
    latitude: 43.5808,
    longitude: 7.1251,
    rayonKm: 100,

    // Jusqu'à combien de jours à l'avance chercher
    joursAVenir: 365,

    // Les DLC et CCQ sont suivis partout dans le monde.
    // Pour limiter à certains pays : ["FR", "BE", "CH", "DE"]. Vide = monde entier.
    paysDlcCcq: [],

    // Discord limite un serveur à 100 événements. Un tournoi local est donc ajouté
    // aux événements quand il est à moins de X jours (la notification, elle,
    // part tout de suite). Les DLC et CCQ sont ajoutés sans attendre.
    joursEvenementsDiscord: 30,
    maxEvenementsDiscord: 90,
  },

  // Gros tournois annoncés par Ravensburger mais pas encore sur le Play Hub.
  // Source : disneylorcana.com/en/play/lorcana-challenge (consulté le 20/12/2026).
  // "pays" sert au filtre paysDlcCcq ; "ville" évite les doublons quand le Play Hub l'ajoute.
  tournoisManuels: [
    { id: "dlc-milwaukee-2027", type: "DLC", nom: "DLC Milwaukee", debut: "2027-02-19", fin: "2027-02-21", ville: "Milwaukee", pays: "US" },
    { id: "dlc-turin-2027", type: "DLC", nom: "DLC Turin", debut: "2027-03-05", fin: "2027-03-07", ville: "Turin", pays: "IT" },
    { id: "dlc-las-vegas-2027", type: "DLC", nom: "DLC Las Vegas", debut: "2027-04-09", fin: "2027-04-11", ville: "Las Vegas", pays: "US" },
    { id: "dlc-lyon-2027", type: "DLC", nom: "DLC Lyon", debut: "2027-05-07", fin: "2027-05-09", ville: "Lyon", pays: "FR", url: "https://www.fanfinity.gg/event/disney-lorcana-challenge-26-27-season-of-villainy-lyon/" },
    { id: "dlc-utrecht-2027", type: "DLC", nom: "DLC Utrecht", debut: "2027-05-28", fin: "2027-05-30", ville: "Utrecht", pays: "NL" },
    { id: "dlc-portland-2027", type: "DLC", nom: "DLC Portland", debut: "2027-06-18", fin: "2027-06-20", ville: "Portland", pays: "US" },
    { id: "dlc-toronto-2027", type: "DLC", nom: "DLC Toronto", debut: "2027-07-16", fin: "2027-07-18", ville: "Toronto", pays: "CA" },
    { id: "dlc-dusseldorf-2027", type: "DLC", nom: "DLC Düsseldorf", debut: "2027-07-23", fin: "2027-07-25", ville: "Düsseldorf", pays: "DE" },
    { id: "ccq-wakefield-2027", type: "CCQ", nom: "CCQ Wakefield", debut: "2027-01-16", fin: "2027-01-17", ville: "Wakefield", pays: "GB", url: "https://lrevents.uk/pages/ccq-wakefield-2027" },
  ],
};
