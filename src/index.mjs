import { readFile, writeFile } from "node:fs/promises";
import config from "../config.mjs";
import { creerDiscord } from "./discord.mjs";
import { agenda } from "./ics.mjs";
import { nettoyer } from "./nettoyage.mjs";
import { estAnnule, tournoisAVenir } from "./playhub.mjs";
import { traiterTournois } from "./tournois.mjs";
import { nouvellesVideos } from "./youtube.mjs";

const ETAT = new URL("../donnees/etat.json", import.meta.url);
const AGENDA = new URL("../donnees/lorcana.ics", import.meta.url);
const essai = process.argv.includes("--essai");
const nettoyage = process.argv.includes("--nettoyage");
const { DISCORD_TOKEN, YOUTUBE_API_KEY } = process.env;
const erreurs = [];

// Mode essai : rien n'est envoyé ni enregistré, tout s'affiche dans le journal
if (essai) {
  console.log("MODE ESSAI : rien ne sera envoyé sur Discord.\n");
  try {
    const liste = await tournoisAVenir(config);
    console.log(`${liste.length} tournois trouvés :`);
    for (const t of liste) {
      console.log(`- [${t.type}] ${t.debut.slice(0, 16)}Z | ${t.nom} | ${t.boutique || t.adresse} | ${t.km ?? "?"} km`);
    }
  } catch (e) {
    erreurs.push(`Play Hub : ${e.message}`);
  }
  if (config.youtube.chaines.length && YOUTUBE_API_KEY) {
    console.log("");
    erreurs.push(...(await nouvellesVideos(config, {}, YOUTUBE_API_KEY, async () => {})));
  } else {
    console.log("\nYouTube ignoré (clé ou liste de chaînes absente).");
  }
} else {
  const manquants = ["serveur", "salonVideos", "salonTournois"].filter((k) => !/^\d{15,22}$/.test(config.discord[k]));
  if (manquants.length) erreurs.push(`config.mjs : identifiant Discord à renseigner (${manquants.join(", ")})`);
  if (!DISCORD_TOKEN) erreurs.push("Secret DISCORD_TOKEN absent");

  if (!erreurs.length) {
    const etat = JSON.parse(await readFile(ETAT, "utf8"));
    const discord = creerDiscord(DISCORD_TOKEN, config);
    try {
      if (nettoyage) await nettoyer(discord, config, etat);
      if (config.youtube.chaines.length && !YOUTUBE_API_KEY) erreurs.push("Secret YOUTUBE_API_KEY absent");
      else {
        erreurs.push(
          ...(await nouvellesVideos(config, etat, YOUTUBE_API_KEY, (v) =>
            discord.message(config.discord.salonVideos, {
              role: config.discord.roleVideos,
              texte: `Nouvelle vidéo de **${v.chaine}** : ${v.titre}\nhttps://www.youtube.com/watch?v=${v.id}`,
            }),
          )),
        );
      }
      const tournois = await tournoisAVenir(config);
      console.log(`${tournois.length} tournois suivis`);
      erreurs.push(...(await traiterTournois({ tournois, etat, config, discord, estAnnule })));
      await writeFile(AGENDA, agenda(tournois));
    } catch (e) {
      erreurs.push(e.message);
    } finally {
      // Toujours enregistrer : sinon les messages déjà partis seraient renvoyés
      await writeFile(ETAT, `${JSON.stringify(etat, null, 1)}\n`);
    }
  }
}

for (const e of erreurs) console.error(`ERREUR : ${e}`);
if (erreurs.length) process.exitCode = 1;
else console.log("Terminé sans erreur.");
