// src/shared/nap/allas.js
// EGY TÉTEL ÁLLÁSA a megnyitott nap végén – a gépi `nap_allapot.py` és `hatra_cimke.py` MÁSOLATA. Ha ott változik, itt is kell.
// Az `elozmeny` a TÖBBI nap `[dátum, mennyiség]` sora, dátum szerint; a mai érték a beviteli mezőből jön. Fék: `tests/futtat.py`.
import { szam } from "./megjelenites.js";

const TURES = 1e-6, NAPOK = ["vasárnap", "hétfő", "kedd", "szerda", "csütörtök", "péntek", "szombat"];
const ossz = (sorok) => sorok.reduce((a, [, m]) => a + m, 0);

/** "nem" | "foly" | "kesz" | "tul" */
export const allapot = (osszes, teljes) =>
  (osszes <= TURES ? "nem" : osszes > teljes + TURES ? "tul" : osszes >= teljes - TURES ? "kesz" : "foly");

/** Kiírható egész százalék vagy null; 99,7% nem „100%", amíg van hátra. */
export function szazalek(osszes, teljes) {
  if (teljes <= 0 || osszes <= TURES) return null;
  const sz = (osszes / teljes) * 100, a = allapot(osszes, teljes);
  if (a === "tul") return Math.max(101, Math.floor(sz + 0.5));
  if (a === "kesz") return 100;
  const le = Math.floor(sz), kerek = sz - le === 0.5 ? le + (le % 2) : Math.round(sz);    // a Python a felet párosra kerekíti
  return Math.min(99, Math.max(1, kerek));
}

function elsoNap(indulo, sorok, jo) {
  let x = indulo;
  for (const [datum, menny] of sorok) { x += menny; if (jo(x)) return datum; }
  return null;
}

/** Vissza: `elozo` (a nap előtt), `osszes` (a nap végéig), `kesobb` (utána beírt), `allapot`, `jelzes` és a `nap`-ja. */
export function napiAllas({ korabbi, elozmeny, datum, mai, teljes }) {
  const elotte = elozmeny.filter(([d]) => d < datum), utana = elozmeny.filter(([d]) => d > datum);
  const elozo = korabbi + ossz(elotte), osszes = elozo + mai, kesobb = ossz(utana), a = allapot(osszes, teljes);
  const tul = (x) => x > teljes + TURES;
  let jelzes = null, nap = null;
  if (a === "tul") {
    if (allapot(elozo, teljes) === "tul") [jelzes, nap] = ["mar_tul", tul(korabbi) ? null : elsoNap(korabbi, elotte, tul)];
    else [jelzes, nap] = ["ma_tul", datum];
  } else if (utana.length) {
    nap = elsoNap(osszes, utana, tul);
    if (nap) jelzes = "kesobb_tul";
    else if (kesobb > TURES) {
      if (a !== "kesz" && allapot(osszes + kesobb, teljes) === "kesz") [jelzes, nap] = ["kesobb_kesz", elsoNap(osszes, utana, (x) => allapot(x, teljes) === "kesz")];
      else jelzes = "kesobb";
    }
  }
  return { elozo, osszes, kesobb, allapot: a, jelzes, nap };
}

/** A sáv három része %-ban, mint a gépi `BevSorDelegate._sav`: korábban, aznap és később beírt (az utóbbi legfeljebb a teljesig). */
export function savReszek(a, teljes) {
  const m = Math.max(a.osszes, teljes);
  if (m <= 0) return [0, 0, 0];
  const elozo = Math.min(m, Math.max(0, a.elozo)), osszes = Math.max(0, a.osszes);
  return [Math.min(elozo, osszes), Math.max(0, osszes - elozo), Math.max(0, Math.min(a.kesobb, m - osszes))].map((x) => (x / m) * 100);
}

const mennyi = (x, egyseg) => `${szam(x, 6)} ${egyseg}`.trim();

/** „kész” / „később kész” / „később túl” / a maradék (a később beírt nélkül; túllépésnél az aznapi többlet, mínusszal). */
export function hatraSzoveg(a, teljes, egyseg) {
  if (a.jelzes === "kesobb_tul") return "később túl";
  if (a.allapot === "kesz") return "kész";
  if (a.jelzes === "kesobb_kesz") return "később kész";
  return mennyi(teljes - a.osszes - (a.allapot === "tul" ? 0 : Math.max(0, a.kesobb)), egyseg);
}

function napFelirat(datum, ev) {
  const [e, h, n] = datum.split("-");
  return `${e === ev ? "" : `${e}.`}${h}.${n}. ${NAPOK[new Date(Number(e), h - 1, Number(n), 12).getDay()]}`;
}

/** Mennyi jön még később, és mikor lesz kész / lépték túl; "" ha nincs mit mondani. */
export function jelzesSzoveg(a, teljes, egyseg, datum) {
  const nap = a.nap ? napFelirat(a.nap, datum.slice(0, 4)) : "", van = a.kesobb > TURES, meg = `még +${mennyi(a.kesobb, egyseg)}`;
  if (a.jelzes === "ma_tul") return `Ezen a napon lépte túl${van ? `, később ${meg}` : ""}`;
  if (a.jelzes === "mar_tul") return `Már korábban túllépve${nap && `: ${nap}`}`;
  if (a.jelzes === "kesobb_tul") {
    const tobblet = a.osszes + a.kesobb - teljes;
    return !van || tobblet <= TURES ? `Később túllépve: ${nap}` : `Később ${meg}, ${mennyi(tobblet, egyseg)} túllépés: ${nap}`;
  }
  if (a.jelzes === "kesobb_kesz") return `Később ${meg}, kész: ${nap}`;
  return a.jelzes === "kesobb" ? `Később ${meg}` : "";
}
