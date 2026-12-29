// src/shared/nap/honap.js
// A HÓNAP NAPJAI ÉS ÖSSZEGEI. Minden nap a `napOsszegek` képletével számol, ahogy a gépi `logika.havi_napi_eredmeny`.
import { szam } from "./megjelenites.js";
import { napOsszegek } from "./osszegek.js";

const ket = (n) => String(n).padStart(2, "0");
export const joHonap = (h) => /^\d{4}-(0[1-9]|1[0-2])$/.test(h ?? "");
export function honapEltol(honap, db) {
  const [e, h] = honap.split("-").map(Number), i = e * 12 + h - 1 + db;
  return `${Math.floor(i / 12)}-${ket((i % 12) + 1)}`;
}
const napok = (honap) => { const [e, h] = honap.split("-").map(Number); return new Date(e, h, 0).getDate(); };
export const honapCim = (honap) => { const [e, h] = honap.split("-").map(Number); return new Date(e, h - 1, 1, 12).toLocaleDateString("hu-HU", { year: "numeric", month: "long" }); };

/** A naptár cellájába: előjeles ezer Ft; milliótól „1,2M” (öt jel fér ki), tízezer alatt egy tizedessel, hogy a kis összeg se látsszon nullának. */
export function rovidPenz(v) {
  const e = Math.round(v), a = Math.abs(e), elo = e < 0 ? "−" : "+";
  if (!a) return "0";
  if (a >= 999_500) return `${elo}${szam(a / 1e6, a < 9_950_000 ? 1 : 0)}M`;
  return elo + (a < 100 ? "0,1" : szam(a / 1000, a < 9950 ? 1 : 0));
}

/** A magyar munkaszüneti napok `HH-NN` alakban, a húsvéthoz kötöttekkel együtt (gépi `stilus.unnepnapok`). */
export function unnepnapok(ev) {
  const a = ev % 19, b = Math.floor(ev / 100), c = ev % 100, d = b >> 2, e = b % 4, g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, l = (32 + 2 * e + 2 * (c >> 2) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), x = h + l - 7 * m + 114;
  const ki = new Set(["01-01", "03-15", "05-01", "08-20", "10-23", "11-01", "12-25", "12-26"]);
  for (const delta of [-2, 0, 1, 49, 50]) { const n = new Date(ev, Math.floor(x / 31) - 1, (x % 31) + 1 + delta, 12); ki.add(`${ket(n.getMonth() + 1)}-${ket(n.getDate())}`); }
  return ki;
}

/**
 * `elso`: a munka első rögzített napja (előtte semmi sem „hiányzik”). Egy sor: { datum, nap, hetnap, bevetel, kiadas, eredmeny,
 * van, rogzitett, unnep, pihen, hianyzik }. A cég által adott szabadnapot a telefon nem ismeri: az csak a gépen van meg.
 */
export function honapSorai({ honap, tetelek, koltsegek, osszesTetel, rezsi, elso, ma }) {
  const unnepek = unnepnapok(Number(honap.slice(0, 4))), naponta = new Map();
  const napja = (d) => naponta.get(d) ?? naponta.set(d, { tetelek: [], koltsegek: [] }).get(d);
  for (const r of tetelek) napja(r.datum).tetelek.push(r);
  for (const r of koltsegek) napja(r.datum).koltsegek.push(r);
  const [ev, ho] = honap.split("-").map(Number), sorok = [], ossz = { bevetel: 0, kiadas: 0, eredmeny: 0 };
  for (let nap = 1; nap <= napok(honap); nap++) {
    const datum = `${honap}-${ket(nap)}`, hetnap = new Date(ev, ho - 1, nap, 12).getDay();
    const { bevetel, kiadas, eredmeny } = naponta.has(datum) ? napOsszegek({ nap: naponta.get(datum), osszesTetel, rezsi, datum }) : { bevetel: 0, kiadas: 0, eredmeny: 0 };
    const van = Boolean(bevetel || kiadas), unnep = unnepek.has(datum.slice(5)), pihen = unnep || hetnap % 6 === 0;
    ossz.bevetel += bevetel; ossz.kiadas += kiadas; ossz.eredmeny += eredmeny;
    sorok.push({ datum, nap, hetnap, bevetel, kiadas, eredmeny, van, rogzitett: naponta.has(datum), unnep, pihen, hianyzik: !naponta.has(datum) && !pihen && datum < ma && Boolean(elso) && datum > elso });
  }
  return { sorok, ossz };
}
