import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { corpsEvenement, creerDiscord } from "../src/discord.mjs";
import { agenda } from "../src/ics.mjs";
import { distanceKm, estAnnule, manuels, tournoisAVenir, typeDe } from "../src/playhub.mjs";
import { traiterTournois } from "../src/tournois.mjs";
import { lireReference, nouvellesVideos } from "../src/youtube.mjs";

const T0 = Date.parse("2026-12-20T14:00:00Z");
const config = {
  discord: { serveur: "1", salonVideos: "2", salonTournois: "3", roleVideos: "", roleTournois: "7", roleDlcCcq: "9" },
  youtube: { chaines: ["@test"], inclureShorts: false },
  tournois: { latitude: 48.8566, longitude: 2.3522, rayonKm: 50, joursAVenir: 365, paysDlcCcq: [], joursEvenementsDiscord: 30, maxEvenementsDiscord: 90 },
  tournoisManuels: [{ id: "lyon", type: "DLC", nom: "DLC Lyon", debut: "2027-05-07", fin: "2027-05-09", ville: "Lyon", pays: "FR" }],
};
const ev = (id, name, start, extra = {}) => ({
  id, name, start_datetime: start, end_datetime: null, full_address: "59 Av. de Versailles, 75016 Paris, France",
  latitude: 48.8475, longitude: 2.2741, event_status: "SCHEDULED", store: { name: "DeouCafe", country: "FR" },
  cost_in_cents: 700, currency: "EUR", capacity: 16, gameplay_format: { name: "Core Constructed" }, ...extra,
});
const berlin = { latitude: 52.51, longitude: 13.47, full_address: "Berlin", store: { name: "FUNtainment", country: "DE" } };

let evenements, details, messages, crees, patchs, videos, shorts, statutMessage;
beforeEach(() => {
  evenements = []; details = {}; messages = []; crees = []; patchs = []; videos = []; shorts = []; statutMessage = 200;
  globalThis.fetch = async (u, o = {}) => {
    const url = new URL(u), p = url.searchParams;
    const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
    if (url.host.includes("ravensburger")) {
      const d = url.pathname.match(/events\/(\d+)\/$/);
      if (d) return details[d[1]] ? json(details[d[1]]) : json({}, 404);
      let l = evenements.filter((e) => Date.parse(e.start_datetime) >= Date.parse(p.get("start_date_after")) && Date.parse(e.start_datetime) <= Date.parse(p.get("start_date_before")));
      if (p.get("name")) l = l.filter((e) => e.name.toLowerCase().includes(p.get("name").toLowerCase()));
      if (p.get("event_configuration_template_id")) l = l.filter((e) => e.event_configuration_template === p.get("event_configuration_template_id"));
      if (p.get("latitude")) l = l.filter((e) => distanceKm(+p.get("latitude"), +p.get("longitude"), e.latitude, e.longitude) < p.get("num_miles") * 1.609);
      return json({ count: l.length, results: l.slice(0, +p.get("page_size")) });
    }
    if (url.host.includes("googleapis")) {
      if (url.pathname.endsWith("channels")) return json({ items: [{ id: "UC" + "a".repeat(22), snippet: { title: "Chaîne Test" } }] });
      const l = p.get("playlistId").startsWith("UUSH") ? shorts : videos;
      return json({ items: l.map((v) => ({ snippet: { title: v.t }, contentDetails: { videoId: v.id, videoPublishedAt: v.d } })) });
    }
    const corps = o.body && JSON.parse(o.body);
    if (url.pathname.endsWith("/messages")) { if (statutMessage === 200) messages.push(corps); return json({}, statutMessage); }
    if (o.method === "POST") { crees.push(corps); return json({ id: `E${crees.length}` }); }
    if (o.method === "PATCH") { patchs.push([url.pathname.split("/").pop(), corps]); return json({}); }
    return json([]);
  };
});
const passage = async (etat, maintenant = T0) =>
  traiterTournois({ tournois: await tournoisAVenir(config, maintenant), etat, config, discord: creerDiscord("t", config), estAnnule, maintenant });

test("distingue DLC, CCQ et tournois locaux (vrais noms du Play Hub)", () => {
  const cas = {
    "Disney Lorcana TCG Challenge Singapore 2027 - Main Event": "DLC",
    "Disney Lorcana Challenge - Saturday - Main Event 2": "DLC",
    "DLC - Weekly Play Di/Do": "LOCAL",
    "DLC - Hyperia City - Set Champ": "LOCAL",
    "DLC - Sun 9am - Villain Challenge: Ursula - Core Constructed": "LOCAL",
    "DLC - Sun 4:30pm - Ink Sprint - Core Constructed": "LOCAL",
    "Lorcana Challenge na IG": "LOCAL",
    "The Imaginarium's Lorcana Weekly Challenge": "LOCAL",
    "InkFest | 1st Edition - CCQ": "CCQ",
    "Disney Lorcana: Season of Villainy - Challenge Championship Qualifier CCQ - Core": "CCQ",
    "Disney Lorcana Challenge Championship Qualifier (CCQ) - Infinity Constructed": "CCQ",
    "Tournoi Lorcana du Mercredi": "LOCAL",
  };
  for (const [nom, type] of Object.entries(cas)) assert.equal(typeDe({ name: nom }), type, nom);
});

test("garde le rayon et tous les DLC/CCQ, écarte le reste", async () => {
  evenements = [
    ev(1, "Tournoi du mercredi", "2026-12-23T18:00:00Z"),
    ev(2, "CCQ - Berlin", "2027-01-16T19:30:00Z", berlin),
    ev(3, "DLC - Weekly Play", "2026-12-22T16:00:00Z", berlin),
    ev(4, "En ligne", "2026-12-23T18:00:00Z", { event_is_online: true }),
  ];
  assert.deepEqual((await tournoisAVenir(config, T0)).map((t) => t.id), ["rph-1", "rph-2", "manuel-lyon"]);
});

test("récupère tout au-delà de 250 résultats", async () => {
  evenements = Array.from({ length: 600 }, (_, i) => ev(i + 1, `T${i}`, new Date(T0 + (i + 1) * 3_600_000).toISOString()));
  assert.equal((await tournoisAVenir(config, T0)).length, 601);
});

test("cycle de vie : démarrage, nouveauté, report, annulation", async () => {
  const etat = {};
  evenements = [ev(1, "Mercredi", "2026-12-23T18:00:00Z"), ev(5, "Lointain", "2027-03-01T18:00:00Z")];
  assert.deepEqual(await passage(etat), []);
  assert.equal(messages.length, 2); // récapitulatif + liste DLC/CCQ
  assert.deepEqual(crees.map((c) => c.name), ["DLC Lyon", "Mercredi"]); // « Lointain » attend

  messages = []; crees = [];
  await passage(etat);
  assert.equal(messages.length + crees.length + patchs.length, 0); // rien de neuf

  evenements.push(ev(2, "CCQ - Berlin", "2027-01-16T19:30:00Z", berlin), ev(6, "Samedi", "2026-12-26T13:00:00Z"));
  await passage(etat);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].content, "<@&9>");
  assert.equal(messages[1].content, "<@&7>");
  assert.equal(crees.length, 2);

  messages = [];
  evenements[0].start_datetime = "2026-12-24T18:00:00Z";
  await passage(etat);
  assert.match(messages[0].embeds[0].title, /Changement de date/);
  assert.equal(patchs.length, 1);

  messages = []; patchs = [];
  details[6] = { event_status: "SCHEDULED" }; // absent de la liste mais toujours prévu
  evenements = evenements.filter((e) => e.id !== 6 && e.id !== 1);
  await passage(etat);
  assert.equal(messages.length, 1);
  assert.match(messages[0].embeds[0].title, /Annulé/);
  assert.deepEqual(patchs[0][1], { status: 4 });
  assert.ok(etat.tournois["rph-6"] && !etat.tournois["rph-1"]);

  await passage(etat, Date.parse("2027-02-10T00:00:00Z"));
  assert.ok(crees.some((c) => c.name === "Lointain")); // entré dans les 30 jours
});

test("un message refusé est retenté au passage suivant", async () => {
  const etat = { tournois: {} };
  evenements = [ev(1, "Mercredi", "2026-12-23T18:00:00Z")];
  statutMessage = 500;
  assert.equal((await passage(etat)).length, 2);
  assert.deepEqual(etat.tournois, {});
  assert.equal(crees.length, 0);
  statutMessage = 200;
  assert.deepEqual(await passage(etat), []);
  assert.equal(messages.length, 2);
});

test("un DLC manuel apparu sur le Play Hub ne crée pas deux événements", async () => {
  evenements = [ev(8, "Disney Lorcana Challenge - Lyon - Main Event", "2027-05-07T07:00:00Z", { full_address: "Eurexpo, Lyon", latitude: 45.73, longitude: 4.95 })];
  await passage({});
  assert.equal(crees.length, 1);
});

test("respecte le plafond d'événements Discord", async () => {
  evenements = Array.from({ length: 120 }, (_, i) => ev(i + 1, `T${i}`, new Date(T0 + (i + 1) * 3_600_000).toISOString()));
  await passage({});
  assert.equal(crees.length, 90);
  assert.equal(crees[0].name, "DLC Lyon");
});

test("YouTube : silence au départ, puis vidéos sans les shorts", async () => {
  const etat = {}, envois = [];
  const go = () => nouvellesVideos(config, etat, "k", async (v) => envois.push(v.id));
  videos = [{ id: "a", t: "Ancienne", d: "2026-01-01T00:00:00Z" }];
  assert.deepEqual(await go(), []);
  assert.equal(envois.length, 0);
  const futur = new Date(Date.now() + 60_000).toISOString();
  videos = [{ id: "c", t: "Short", d: futur }, { id: "b", t: "Neuve", d: futur }, { id: "z", t: "Vieille", d: "2025-01-01T00:00:00Z" }, ...videos];
  shorts = [{ id: "c", t: "Short", d: futur }];
  await go(); await go();
  assert.deepEqual(envois, ["b"]);
});

test("formats de chaînes acceptés", () => {
  const id = "UC" + "b".repeat(22);
  assert.deepEqual(lireReference("@Pseudo"), { forHandle: "@Pseudo" });
  assert.deepEqual(lireReference("https://www.youtube.com/@Pseudo/videos"), { forHandle: "@Pseudo" });
  assert.deepEqual(lireReference(id), { id });
  assert.deepEqual(lireReference(`https://youtube.com/channel/${id}`), { id });
  assert.throws(() => lireReference("Pseudo"));
});

test("limites de Discord et format de l'agenda", async () => {
  evenements = [ev(1, "é,;".repeat(80), "2026-12-23T18:00:00Z", { full_address: "x".repeat(300) })];
  const liste = await tournoisAVenir(config, T0);
  const c = corpsEvenement(liste[0]);
  assert.ok(c.name.length <= 100 && c.entity_metadata.location.length <= 100);
  const ics = agenda(liste);
  assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
  assert.match(ics, /DTSTART;VALUE=DATE:20270507\r\nDTEND;VALUE=DATE:20270510/);
  assert.equal(manuels(config.tournoisManuels, Date.parse("2028-01-01")).length, 0);
});
