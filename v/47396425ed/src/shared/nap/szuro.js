// src/shared/nap/szuro.js – a Bevétel lap szűrői: a gépi állapotok (`nap_allapot.ALLAPOTOK`), a „csak bevitt" kapcsoló helyett a „Beírt"
import { napiAllas } from "./allas.js";

export const SZUROK = [["beirt", "Beírt"], ["foly", "Folyamatban"], ["nem", "Nem kezdett"], ["kesz", "Kész"], ["tul", "Túllépés"], ["mind", "Mind"]];

/** A tétel állása a nap végén, az épp beírt számmal együtt; null, amíg a többi nap nem jött meg. `c`: { sz, datum, elozmeny }. */
export function allasa(c, t) {
  if (!(c.elozmeny instanceof Map)) return null;
  const mai = c.sz.nap.tetelek.find((r) => r.tetel_id === t.id)?.mennyiseg || 0;
  return napiAllas({ korabbi: t.korabbi || 0, elozmeny: c.elozmeny.get(t.id) ?? [], datum: c.datum, mai, teljes: t.mennyiseg || 0 });
}

const beirtak = (nap) => nap.tetelek.filter((r) => r.mennyiseg || Number.isNaN(r.mennyiseg)).map((r) => r.tetel_id);   // az elírt szám is beírás

/**
 * A „Beírt" sorai. A költségvetésből azóta törölt tétel nullázva is itt marad: máshol nem érhető el, és mentéskor észrevétlenül
 * lekerülne a napról.
 */
function beirtSorok(c, koltsegvetes) {
  const elok = new Set(koltsegvetes.map((t) => t.id));
  return [...new Set([...beirtak(c.sz.nap), ...beirtak(c.sz.eredeti).filter((id) => !elok.has(id))])];
}

/** Hány tétel van egy-egy szűrőben; az állapotoké null, amíg (vagy ha) a többi nap adata hiányzik. */
export function szuroDb(c, koltsegvetes) {
  const van = c.elozmeny instanceof Map, db = { beirt: beirtSorok(c, koltsegvetes).length, foly: 0, nem: 0, kesz: 0, tul: 0, mind: koltsegvetes.length };
  if (van) for (const t of koltsegvetes) db[allasa(c, t).allapot]++;
  return van ? db : { ...db, foly: null, nem: null, kesz: null, tul: null };
}

/** Beállítja a kezdő szűrőt. Amíg a többi nap adata nincs meg, csak ideiglenes (`c.szuroVar`): utána, akár másik fülről visszatérve, újra dől el. */
export function szuroIndul(c, koltsegvetes) {
  if (c.szuro !== null && !c.szuroVar) return;
  c.szuro = kezdoSzuro(c, koltsegvetes);
  c.szuroVar = c.szuro === "foly" && c.elozmeny === null;
}

/** Megnyitáskor: kitöltött napon a beírt, üresen a folyamatban lévő tételek; ha ilyen nincs vagy nem tudható, a teljes költségvetés. */
export function kezdoSzuro(c, koltsegvetes) {
  if (beirtak(c.sz.eredeti).length || beirtak(c.sz.nap).length) return "beirt";
  if (c.elozmeny === null) return "foly";            // még tölt: a lap addig vár vele
  return szuroDb(c, koltsegvetes).foly ? "foly" : "mind";
}

export function szurt(c, koltsegvetes, szuro) {
  if (szuro === "mind") return koltsegvetes;
  if (szuro === "beirt") return beirtSorok(c, koltsegvetes).map(c.tetel);
  return c.elozmeny instanceof Map ? koltsegvetes.filter((t) => allasa(c, t).allapot === szuro) : [];
}
