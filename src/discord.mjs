// Petit client Discord : messages et événements programmés.
const API = "https://discord.com/api/v10";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export class ErreurDiscord extends Error {
  constructor(statut, texte) {
    super(`Discord a répondu ${statut} : ${texte}`);
    this.statut = statut;
  }
}

export function creerDiscord(token, config) {
  const { serveur } = config.discord;

  async function appel(methode, chemin, corps) {
    for (let essai = 1; ; essai++) {
      const rep = await fetch(API + chemin, {
        method: methode,
        headers: {
          Authorization: `Bot ${token}`,
          "Content-Type": "application/json",
          "User-Agent": "DiscordBot (bot-lorcanion, 1.0)",
        },
        body: corps && JSON.stringify(corps),
        signal: AbortSignal.timeout(20_000),
      });
      if (rep.status === 429) {
        const { retry_after: attente = 5 } = await rep.json().catch(() => ({}));
        if (attente <= 60 && essai < 5) {
          await pause(attente * 1000 + 250);
          continue;
        }
        throw new ErreurDiscord(429, "trop de demandes, reprise au prochain passage");
      }
      if (!rep.ok) throw new ErreurDiscord(rep.status, (await rep.text()).slice(0, 300));
      return rep.status === 204 ? null : rep.json();
    }
  }

  return {
    message(salon, { texte = "", embeds, role }) {
      return appel("POST", `/channels/${salon}/messages`, {
        content: [role && `<@&${role}>`, texte].filter(Boolean).join(" "),
        embeds,
        // Un titre contenant @everyone ne doit jamais notifier tout le monde
        allowed_mentions: { parse: [], roles: role ? [role] : [] },
      });
    },
    lireMessages: (salon, avant) =>
      appel("GET", `/channels/${salon}/messages?limit=100${avant ? `&before=${avant}` : ""}`),
    supprimerMessage: (salon, id) => appel("DELETE", `/channels/${salon}/messages/${id}`),
    moi: () => appel("GET", "/users/@me"),
    supprimerEvenement: (id) => appel("DELETE", `/guilds/${serveur}/scheduled-events/${id}`),
    evenements: () => appel("GET", `/guilds/${serveur}/scheduled-events`),
    creerEvenement: (t) => appel("POST", `/guilds/${serveur}/scheduled-events`, corpsEvenement(t)),
    modifierEvenement: (id, t) => appel("PATCH", `/guilds/${serveur}/scheduled-events/${id}`, corpsEvenement(t)),
    annulerEvenement: (id) => appel("PATCH", `/guilds/${serveur}/scheduled-events/${id}`, { status: 4 }),
  };
}

const couper = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function details(t) {
  return [
    t.format && `Format : ${t.format}`,
    t.prix && `Inscription : ${t.prix}`,
    t.places && `Places : ${t.places}`,
    t.km != null && `Distance : ${t.km} km`,
  ].filter(Boolean);
}

export const lieu = (t) => [t.boutique, t.adresse].filter(Boolean).join(", ") || "Lieu à confirmer";

export function corpsEvenement(t) {
  const prefixe = t.type === "LOCAL" || t.nom.toUpperCase().includes(t.type) ? "" : `[${t.type}] `;
  return {
    name: couper(prefixe + t.nom, 100),
    description: couper([...details(t), t.url].join("\n"), 1000),
    scheduled_start_time: t.debut,
    scheduled_end_time: t.fin,
    privacy_level: 2,
    entity_type: 3, // événement hors Discord
    channel_id: null,
    entity_metadata: { location: couper(lieu(t), 100) },
  };
}
