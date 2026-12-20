// Nouvelles vidéos via l'API officielle YouTube (gratuite, 1 unité par appel).
const API = "https://www.googleapis.com/youtube/v3";

async function lire(chemin, params, cle) {
  const rep = await fetch(`${API}/${chemin}?${new URLSearchParams(params)}`, {
    headers: { "x-goog-api-key": cle },
    signal: AbortSignal.timeout(20_000),
  });
  if (rep.status === 404) return null;
  if (!rep.ok) {
    const detail = await rep.json().catch(() => ({}));
    throw new Error(`YouTube a répondu ${rep.status} : ${detail.error?.message ?? ""}`);
  }
  return rep.json();
}

export function lireReference(ref) {
  const id = ref.match(/(?:^|\/channel\/)(UC[\w-]{22})(?:$|[/?])/)?.[1];
  if (id) return { id };
  const pseudo = ref.match(/@([^/?\s]+)/)?.[1];
  if (pseudo) return { forHandle: `@${decodeURIComponent(pseudo)}` };
  throw new Error(`Chaîne YouTube non reconnue : « ${ref} » (attendu : @pseudo, lien avec @, ou UC...)`);
}

async function trouverChaine(ref, cle) {
  const rep = await lire("channels", { part: "snippet", ...lireReference(ref) }, cle);
  const c = rep?.items?.[0];
  if (!c) throw new Error(`Chaîne YouTube introuvable : ${ref}`);
  return { id: c.id, nom: c.snippet.title };
}

async function listeLecture(prefixe, idChaine, cle) {
  const rep = await lire(
    "playlistItems",
    { part: "snippet,contentDetails", playlistId: prefixe + idChaine.slice(2), maxResults: "20" },
    cle,
  );
  return (rep?.items ?? []).map((v) => ({
    id: v.contentDetails.videoId,
    titre: v.snippet.title,
    date: v.contentDetails.videoPublishedAt ?? null,
  }));
}

// Met à jour etat.chaines et appelle envoyer(video) pour chaque nouveauté.
// Au premier passage sur une chaîne, tout est marqué « vu » sans notification.
export async function nouvellesVideos(config, etat, cle, envoyer) {
  const erreurs = [];
  etat.chaines ??= {};
  for (const ref of config.youtube.chaines) {
    try {
      const suivi = etat.chaines[ref] ?? (await trouverChaine(ref, cle));
      // UU + identifiant = toutes les mises en ligne ; UUSH = uniquement les shorts
      const videos = (await listeLecture("UU", suivi.id, cle)).filter((v) => v.date);
      if (!suivi.vues) {
        suivi.vues = videos.map((v) => v.id);
        suivi.depuis = new Date().toISOString();
        etat.chaines[ref] = suivi;
        console.log(`Chaîne ajoutée : ${suivi.nom}`);
        continue;
      }
      const vues = new Set(suivi.vues);
      const inedites = videos.filter((v) => !vues.has(v.id));
      if (!inedites.length) continue;
      const shorts = config.youtube.inclureShorts
        ? new Set()
        : new Set((await listeLecture("UUSH", suivi.id, cle)).map((v) => v.id));
      for (const v of inedites.reverse()) {
        // Une vieille vidéo peut remonter dans la liste si une autre est supprimée
        if (v.date > suivi.depuis && !shorts.has(v.id)) await envoyer({ ...v, chaine: suivi.nom });
        suivi.vues.push(v.id);
      }
      suivi.vues = suivi.vues.slice(-100);
    } catch (e) {
      erreurs.push(`${ref} : ${e.message}`);
    }
  }
  return erreurs;
}
