// src/shared/nap/uj_tetel.js
// ÚJ TÉTEL AZ ÁRLISTÁBA – képernyő és hálózat nélkül: mi vehető fel, mi hasonlít rá, és mikor nem írhat a napra.
// Az azonosság a gépével egyezik: ugyanabban a csoportban betűre azonos név (szélső szóköz nélkül, mint az Árak lapon).
import { sima, szavak } from "./szoveg.js";
import { elsoSor, fuvarBont, szamBe } from "./szerkesztes.js";

export const nevTiszta = (nev) => String(nev ?? "").trim().replace(/\s+/g, " ");
export const azonosMinta = (mintak, kat, nev) => mintak.find((m) => m.kategoria_id === kat && nevTiszta(m.megnevezes) === nev) ?? null;

/** Legfeljebb három olyan sor, amelyiknek van közös szava a beírt névvel; a kiválasztott csoporté elöl. */
export function hasonlok(mintak, kat, nev) {
  const keres = szavak(nev).filter((s) => s.length >= 3 && !/^\d+$/.test(s));
  if (!keres.length) return [];
  const pont = (m) => { const van = szavak(m.megnevezes); return keres.filter((s) => van.some((v) => v.startsWith(s) || (v.length >= 4 && s.startsWith(v)))).length; };
  return mintak.map((m) => [m, pont(m)]).filter(([, p]) => p > 0)
    .sort(([a, p], [b, q]) => (b.kategoria_id === kat) - (a.kategoria_id === kat) || q - p || (sima(a.megnevezes) < sima(b.megnevezes) ? -1 : 1))
    .slice(0, 3).map(([m]) => m);
}

/**
 * A kitöltött lap → { sor, mennyiseg } vagy { mezo, hiba }. `sor.egysegar` null: nincs még ára (a gép is így tárolja).
 * Ami aznap már be van írva, azt innen nem írjuk át: a művezető nem látná, mit cserélt le.
 */
export function ellenoriz(nap, { kat, nev, egyseg, ar, menny }) {
  const megnevezes = nevTiszta(nev), egysegar = szamBe(ar), mennyiseg = szamBe(menny), hiba = (mezo, szoveg) => ({ mezo, hiba: szoveg });
  if (!megnevezes) return hiba("nev", "Írd be a tétel nevét.");
  if (fuvarBont({ kategoria_id: kat, megnevezes })) return hiba("nev", "Ezt a nevet a fuvar használja. Adj meg másikat.");
  if (Number.isNaN(egysegar)) return hiba("ar", "Az egységár nem jó szám.");
  if (Number.isNaN(mennyiseg)) return hiba("menny", "A mai mennyiség nem jó szám.");
  if (mennyiseg && !egysegar) return hiba("ar", "A mai mennyiséghez egységár is kell. Ár nélkül hagyd üresen a mennyiséget.");
  const mar = nap.koltsegek[elsoSor(nap, kat, megnevezes)];
  if (mennyiseg && mar?.mennyiseg) return hiba("menny", MAR_BEIRVA);
  return { sor: { kategoria_id: kat, megnevezes, egysegar: egysegar || null, egyseg: nevTiszta(egyseg) || null }, mennyiseg };
}

export const MAR_BEIRVA = "Ebből ma már van beírva mennyiség. Azt a Kiadás lapon, a csoportjában javítsd.";
/** Ugyanaz-e az ára és az egysége, mint amit beírtak? Ha nem, a felvétel előtt szólni kell. A mező 3 tizedest tud, az árlista többet is. */
export const ugyanaz = (m, sor) => Math.abs((m.egysegar || 0) - (sor.egysegar || 0)) < 0.001 && (nevTiszta(m.egyseg) || null) === sor.egyseg;
