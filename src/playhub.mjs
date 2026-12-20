// Lecture des tournois sur le Play Hub Ravensburger (API non documentée).
const API = "https://api.cloudflare.ravensburgerplay.com/hydraproxy/api/v2";
const PAGE = 250; // maximum renvoyé par le Play Hub
const JOUR = 86_400_000;
const MODELE_CCQ = "bfb07b77-db0c-4a4f-adbe-f05e0ddf8a7a";
const PAGE_OFFICIELLE = "https://www.disneylorcana.com/en-GB/play/lorcana-challenge";

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function lire(chemin) {
  for (let essai = 1; ; essai++) {
    let rep;
    try {
      rep = await fetch(API + chemin, {
        headers: { Accept: "application/json", Referer: "https://tcg.ravensburgerplay.com/" },
        signal: AbortSignal.timeout(40_000),
      });
    } catch (e) {
      if (essai >= 3) throw new Error(`Play Hub injoignable : ${e.message}`);
    }
    if (rep?.ok) return rep.json();
    if (rep?.status === 404) return null;
    if (rep && (essai >= 3 || (rep.status < 500 && rep.status !== 429))) {
      throw new Error(`Play Hub a répondu ${rep.status}`);
    }
    await pause(2000 * essai);
  }
}

// L'ordre des pages du Play Hub n'est pas stable : au lieu de tourner les pages,
// on coupe la période en deux jusqu'à ce que tout tienne sur une seule.
async function chercher(filtres, debut, fin) {
  const trouves = new Map();
  const aFaire = [[debut, fin]];
  for (let n = 0; aFaire.length; n++) {
    if (n > 200) throw new Error("Trop de requêtes vers le Play Hub : réduis le rayon.");
    const [a, b] = aFaire.pop();
    const q = new URLSearchParams({
      game_slug: "disney-lorcana",
      display_statuses: "upcoming",
      page_size: String(PAGE),
      start_date_after: new Date(a).toISOString(),
      start_date_before: new Date(b).toISOString(),
      ...filtres,
    });
    const page = await lire(`/events/?${q}`);
    if (!page || !Array.isArray(page.results)) throw new Error("Réponse inattendue du Play Hub");
    if ((page.count ?? 0) > page.results.length && b - a > 60_000) {
      const milieu = Math.floor((a + b) / 2);
      aFaire.push([a, milieu], [milieu, b]);
    } else {
      for (const e of page.results) trouves.set(e.id, e);
    }
    await pause(300);
  }
  return [...trouves.values()];
}

export function distanceKm(la1, lo1, la2, lo2) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((la2 - la1) * r) / 2) ** 2 +
    Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// « DLC » tout seul ne suffit pas : une boutique allemande préfixe tous ses
// tournois hebdos par « DLC », et chaque vrai DLC a des dizaines d'à-côtés.
export function typeDe(e) {
  const nom = e.name ?? "";
  if (/weekly|hebdo|practice|training|entra[iî]nement|side event/i.test(nom)) return "LOCAL";
  if (e.event_configuration_template === MODELE_CCQ) return "CCQ";
  if (/\bccq\b|challenge championship qualifier/i.test(nom)) return "CCQ";
  if (/^\s*dlc\s*-\s*(mon|tue|wed|thu|fri|sat|sun)\w*\s+\d/i.test(nom)) return "LOCAL";
  if (/disney lorcana\s*(tcg)?\s*[:-]?\s*challenge/i.test(nom)) return "DLC";
  if (/\bdlc\b/i.test(nom) && /main event/i.test(nom)) return "DLC";
  return "LOCAL";
}

export function normaliser(e, cfg) {
  if (e.event_is_online || e.is_test_event || e.is_template || !e.start_datetime) return null;
  const boutique = e.store ?? {};
  const lat = e.latitude ?? e.coordinates?.coordinates?.[1] ?? e.coordinates?.[1] ?? boutique.latitude;
  const lon = e.longitude ?? e.coordinates?.coordinates?.[0] ?? e.coordinates?.[0] ?? boutique.longitude;
  const situe = lat != null && lon != null && Number.isFinite(+lat) && Number.isFinite(+lon);
  const debut = new Date(e.start_datetime);
  let fin = new Date(e.end_datetime ?? NaN);
  if (!(fin > debut)) fin = new Date(+debut + 5 * 3_600_000);
  return {
    id: `rph-${e.id}`,
    type: typeDe(e),
    nom: (e.name || "Tournoi Lorcana").trim(),
    debut: debut.toISOString(),
    fin: fin.toISOString(),
    boutique: boutique.name ?? "",
    pays: boutique.country ?? "",
    adresse: (e.full_address ?? "").replace(/\s*\n\s*/g, ", "),
    km: situe ? Math.round(distanceKm(cfg.latitude, cfg.longitude, +lat, +lon)) : null,
    format: e.gameplay_format?.name ?? "",
    // 0 veut souvent dire « prix non renseigné » : on n'affiche donc jamais « gratuit »
    prix: e.cost_in_cents > 0 ? `${e.cost_in_cents / 100} ${e.currency ?? ""}`.trim() : "",
    places: e.capacity || null,
    url: `https://tcg.ravensburgerplay.com/events/${e.id}`,
  };
}

export function manuels(liste, maintenant = Date.now()) {
  return liste
    .map((m) => ({
      id: `manuel-${m.id}`,
      type: m.type,
      nom: m.nom,
      debut: `${m.debut}T08:00:00.000Z`,
      fin: `${m.fin}T18:00:00.000Z`,
      journee: [m.debut, m.fin],
      ville: m.ville,
      boutique: "",
      pays: m.pays ?? "",
      adresse: m.ville,
      km: null,
      format: "",
      prix: "",
      places: null,
      url: m.url ?? PAGE_OFFICIELLE,
    }))
    .filter((t) => Date.parse(t.debut) > maintenant);
}

export function garder(t, cfg) {
  if (t.km != null && t.km <= cfg.rayonKm) return true;
  if (t.type === "LOCAL") return false;
  return !cfg.paysDlcCcq?.length || cfg.paysDlcCcq.includes(t.pays);
}

const sansAccent = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Un gros tournoi saisi à la main puis apparu sur le Play Hub ne doit pas
// donner deux événements Discord.
export function marquerDoublons(tournois) {
  const mains = tournois.filter((t) => t.ville);
  for (const t of tournois) {
    if (t.ville || t.type === "LOCAL") continue;
    const texte = sansAccent(`${t.nom} ${t.adresse}`);
    const m = mains.find(
      (x) =>
        x.type === t.type &&
        texte.includes(sansAccent(x.ville)) &&
        Date.parse(t.debut) >= Date.parse(x.debut) - JOUR &&
        Date.parse(t.debut) <= Date.parse(x.fin),
    );
    if (m) t.doublonDe = m.id;
  }
  return tournois;
}

export async function tournoisAVenir(config, maintenant = Date.now()) {
  const cfg = config.tournois;
  const fin = maintenant + cfg.joursAVenir * JOUR;
  const bruts = new Map();
  const recherches = [
    {
      latitude: String(cfg.latitude),
      longitude: String(cfg.longitude),
      num_miles: String(Math.ceil(cfg.rayonKm / 1.609) + 1),
    },
    { event_configuration_template_id: MODELE_CCQ },
    { name: "CCQ" },
    { name: "Qualifier" },
    { name: "Challenge" },
    { name: "DLC" },
  ];
  for (const r of recherches) {
    for (const e of await chercher(r, maintenant, fin)) bruts.set(e.id, e);
  }
  const tous = [...bruts.values()]
    .filter((e) => !/cancel/i.test(e.event_status ?? ""))
    .map((e) => normaliser(e, cfg))
    .filter(Boolean);
  return marquerDoublons([...tous, ...manuels(config.tournoisManuels ?? [], maintenant)])
    .filter((t) => garder(t, cfg) && Date.parse(t.debut) > maintenant)
    .sort((a, b) => a.debut.localeCompare(b.debut));
}

// Un tournoi absent de la liste n'est pas forcément annulé : on vérifie sa fiche.
export async function estAnnule(id) {
  const e = await lire(`/events/${id.replace("rph-", "")}/`);
  return !e || /cancel/i.test(e.event_status ?? "");
}
