// Agenda au format iCalendar, auquel chacun peut s'abonner.
import { details, lieu } from "./discord.mjs";

const echapper = (s) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const date = (iso) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");

// La norme limite les lignes à 75 octets
function plier(ligne) {
  const morceaux = [];
  let courant = "";
  for (const c of ligne) {
    if (Buffer.byteLength(courant + c) > 73) {
      morceaux.push(courant);
      courant = "";
    }
    courant += c;
  }
  return [...morceaux, courant].join("\r\n ");
}

function dates(t) {
  if (!t.journee) return [`DTSTART:${date(t.debut)}`, `DTEND:${date(t.fin)}`];
  const lendemain = new Date(Date.parse(t.journee[1]) + 86_400_000).toISOString().slice(0, 10);
  return [
    `DTSTART;VALUE=DATE:${t.journee[0].replaceAll("-", "")}`,
    `DTEND;VALUE=DATE:${lendemain.replaceAll("-", "")}`,
  ];
}

export function agenda(tournois) {
  const lignes = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//bot-lorcanion//FR",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Tournois Lorcana",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const t of tournois.filter((x) => !x.doublonDe)) {
    lignes.push(
      "BEGIN:VEVENT",
      `UID:${t.id}@bot-lorcanion`,
      `DTSTAMP:${date(t.debut)}`, // fixe, pour ne pas réécrire le fichier à chaque passage
      ...dates(t),
      `SUMMARY:${echapper(t.nom)}`,
      `LOCATION:${echapper(lieu(t))}`,
      `DESCRIPTION:${echapper([...details(t), t.url].join("\n"))}`,
      `URL:${t.url}`,
      "END:VEVENT",
    );
  }
  return [...lignes, "END:VCALENDAR", ""].map(plier).join("\r\n");
}
