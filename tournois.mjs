// Compare les tournois trouvés avec ceux déjà connus, puis notifie.
import { corpsEvenement, details, lieu } from "./discord.mjs";

const JOUR = 86_400_000;
const quand = (iso) => `<t:${Math.floor(Date.parse(iso) / 1000)}:F>`;
const propre = (s) => s.replace(/([\[\]*_`~|\\])/g, "\\$1");
const lien = (t) => `[${propre(t.nom)}](${t.url})`;
const ligne = (t) =>
  `• ${t.journee ? `<t:${Math.floor(Date.parse(t.debut) / 1000)}:D>` : quand(t.debut)}\n${lien(t)} (${propre(t.boutique || t.adresse)}${t.km != null ? `, ${t.km} km` : ""})`;
const gros = (t) => t.type !== "LOCAL";

const resume = (t) => ({ nom: t.nom, type: t.type, debut: t.debut, fin: t.fin, lieu: lieu(t), url: t.url });

function paquets(lignes, max = 3800) {
  const sortie = [""];
  for (const l of lignes) {
    if (sortie.at(-1).length + l.length + 2 > max) sortie.push("");
    sortie[sortie.length - 1] += (sortie.at(-1) ? "\n\n" : "") + l;
  }
  return sortie.filter(Boolean);
}

async function envoyerListe(discord, salon, titre, liste, role) {
  const blocs = paquets(liste.map(ligne));
  for (const [i, description] of blocs.entries()) {
    await discord.message(salon, {
      embeds: [{ title: i ? `${titre} (suite)` : titre, description, color: 0x2a9d8f }],
      role: i ? "" : role,
    });
  }
}

// Si un passage a créé des événements sans pouvoir l'enregistrer, on les retrouve
// ici : repris s'ils manquent au suivi, supprimés s'ils font doublon.
// Seuls les événements créés par le bot lui-même sont concernés.
async function reconcilier(discord, tournois, connus) {
  const existants = await discord.evenements();
  if (!existants.length) return 0;
  const { id: moi } = await discord.moi();
  const cle = (nom, debut) => `${nom}|${Date.parse(debut)}`;
  const ids = new Set(existants.map((e) => e.id));
  const suivis = new Set(Object.values(connus).map((c) => c.evenement).filter(Boolean));
  const parCle = new Map();
  for (const t of tournois) {
    const corps = corpsEvenement(t);
    if (connus[t.id] && !t.doublonDe) parCle.set(cle(corps.name, t.debut), connus[t.id]);
  }
  let supprimes = 0;
  for (const e of existants) {
    if (!moi || e.creator_id !== moi || suivis.has(e.id)) continue;
    const c = parCle.get(cle(e.name, e.scheduled_start_time));
    if (!c || c.evenement === null) continue;
    if (c.evenement && ids.has(c.evenement)) {
      await discord.supprimerEvenement(e.id);
      supprimes++;
    } else {
      c.evenement = e.id;
      suivis.add(e.id);
    }
  }
  if (supprimes) console.log(`${supprimes} événement(s) en double supprimé(s)`);
  return existants.length - supprimes;
}

export async function traiterTournois({ tournois, etat, config, discord, estAnnule, maintenant = Date.now() }) {
  const erreurs = [];
  const { salonTournois: salon, roleTournois, roleDlcCcq } = config.discord;
  const premier = !etat.tournois;
  const connus = (etat.tournois ??= {});

  // 1. Nouveautés
  const nouveaux = tournois.filter((t) => !connus[t.id]);
  const nouveauxGros = nouveaux.filter(gros);
  const nouveauxLocaux = nouveaux.filter((t) => !gros(t));
  const retenir = (t) => (connus[t.id] = resume(t));

  if (premier) {
    // Pas d'avalanche de messages au démarrage : un simple récapitulatif
    try {
      await discord.message(salon, {
        embeds: [{
          title: "Le suivi des tournois est lancé",
          description:
            `${nouveauxLocaux.length} tournois à moins de ${config.tournois.rayonKm} km et ` +
            `${nouveauxGros.length} DLC / CCQ suivis. Les prochains ajouts seront annoncés ici.`,
          color: 0x2a9d8f,
        }],
      });
      if (nouveauxGros.length) await envoyerListe(discord, salon, "DLC et CCQ à venir", nouveauxGros);
      nouveaux.forEach(retenir);
    } catch (e) {
      delete etat.tournois; // on refera le démarrage au prochain passage
      throw e;
    }
  } else {
    for (const t of nouveauxGros) {
      try {
        await discord.message(salon, {
          role: roleDlcCcq,
          embeds: [{
            title: `Nouveau ${t.type} : ${t.nom}`.slice(0, 256),
            url: t.url,
            description: [quand(t.debut), propre(lieu(t)), ...details(t)].join("\n"),
            color: t.type === "DLC" ? 0xe9b949 : 0x7b4fb5,
          }],
        });
        retenir(t);
      } catch (e) {
        erreurs.push(`Annonce ${t.nom} : ${e.message}`);
      }
    }
    if (nouveauxLocaux.length) {
      try {
        const s = nouveauxLocaux.length > 1 ? "x" : "";
        await envoyerListe(
          discord, salon,
          `${nouveauxLocaux.length} nouveau${s} tournoi${s ? "s" : ""} près de chez nous`,
          nouveauxLocaux, roleTournois,
        );
        nouveauxLocaux.forEach(retenir);
      } catch (e) {
        erreurs.push(`Annonce des tournois locaux : ${e.message}`);
      }
    }
  }

  // 2. Changements de date, de lieu ou de nom
  for (const t of tournois) {
    const c = connus[t.id];
    if (!c) continue;
    const dateChangee = c.debut !== t.debut;
    const autre = c.nom !== t.nom || c.lieu !== lieu(t) || Math.abs(Date.parse(c.fin) - Date.parse(t.fin)) > 15 * 60_000;
    if (!dateChangee && !autre) continue;
    try {
      if (c.evenement) await discord.modifierEvenement(c.evenement, t);
    } catch (e) {
      if (e.statut !== 404) {
        erreurs.push(`Mise à jour ${t.nom} : ${e.message}`);
        continue;
      }
      c.evenement = null; // supprimé à la main sur Discord : on respecte ce choix
    }
    try {
      if (dateChangee) {
        await discord.message(salon, {
          embeds: [{
            title: `Changement de date : ${t.nom}`.slice(0, 256),
            url: t.url,
            description: `Avant : ${quand(c.debut)}\nMaintenant : ${quand(t.debut)}`,
            color: 0xe76f51,
          }],
        });
      }
      Object.assign(c, resume(t));
    } catch (e) {
      erreurs.push(`Annonce du changement ${t.nom} : ${e.message}`);
    }
  }

  // 3. Annulations, et oubli des tournois passés
  const presents = new Set(tournois.map((t) => t.id));
  let verifications = 0;
  for (const [id, c] of Object.entries(connus)) {
    if (Date.parse(c.debut) <= maintenant) {
      delete connus[id];
      continue;
    }
    if (presents.has(id) || !id.startsWith("rph-") || ++verifications > 20) continue;
    try {
      if (!(await estAnnule(id))) continue;
      if (c.evenement) {
        await discord.annulerEvenement(c.evenement).catch((e) => {
          if (e.statut !== 404) throw e;
        });
        c.evenement = null;
      }
      await discord.message(salon, {
        embeds: [{
          title: `Annulé ou retiré du Play Hub : ${c.nom}`.slice(0, 256),
          url: c.url,
          description: `Il était prévu ${quand(c.debut)}.`,
          color: 0xc1121f,
        }],
      });
      delete connus[id];
    } catch (e) {
      erreurs.push(`Vérification ${c.nom} : ${e.message}`);
    }
  }

  // 4. Événements Discord : DLC / CCQ d'abord, puis les locaux les plus proches en date
  let nombre;
  try {
    nombre = await reconcilier(discord, tournois, connus);
  } catch (e) {
    return [...erreurs, `Événements Discord : ${e.message}`];
  }
  const limite = maintenant + config.tournois.joursEvenementsDiscord * JOUR;
  const aCreer = tournois
    .filter((t) => connus[t.id] && connus[t.id].evenement === undefined && !t.doublonDe)
    .filter((t) => gros(t) || Date.parse(t.debut) <= limite)
    .sort((a, b) => gros(b) - gros(a) || a.debut.localeCompare(b.debut));
  let libres = config.tournois.maxEvenementsDiscord - nombre;
  for (const t of aCreer) {
    if (libres-- <= 0) {
      console.log("Plafond d'événements Discord atteint : la suite viendra quand des places se libèrent.");
      break;
    }
    try {
      connus[t.id].evenement = (await discord.creerEvenement(t)).id;
    } catch (e) {
      if (e.statut === 429) {
        console.log("Discord demande de ralentir : les autres événements seront créés au prochain passage.");
        break;
      }
      erreurs.push(`Événement ${t.nom} : ${e.message}`);
      if (e.statut === 403) break;
    }
  }
  return erreurs;
}
