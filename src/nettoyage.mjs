// Supprime tout ce que le bot a publié côté tournois, pour repartir proprement.
// Ne touche ni aux messages des membres, ni aux annonces de vidéos (sans encadré),
// ni aux événements créés par quelqu'un d'autre que le bot.
export async function nettoyer(discord, config, etat) {
  const { id: moi } = await discord.moi();
  let evenements = 0;
  let messages = 0;
  for (const e of await discord.evenements()) {
    if (e.creator_id !== moi) continue;
    await discord.supprimerEvenement(e.id).catch((err) => {
      if (err.statut !== 404) throw err;
    });
    evenements++;
  }
  const salon = config.discord.salonTournois;
  let avant;
  for (let page = 0; page < 10; page++) {
    const liste = await discord.lireMessages(salon, avant);
    if (!liste.length) break;
    for (const m of liste) {
      if (m.author?.id !== moi || !m.embeds?.length) continue;
      await discord.supprimerMessage(salon, m.id).catch((err) => {
        if (err.statut !== 404) throw err;
      });
      messages++;
    }
    avant = liste.at(-1).id;
  }
  delete etat.tournois;
  console.log(`Nettoyage : ${evenements} événement(s) et ${messages} message(s) supprimés.`);
}
