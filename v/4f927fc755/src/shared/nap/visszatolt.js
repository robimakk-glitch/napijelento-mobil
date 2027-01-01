// src/shared/nap/visszatolt.js – a félbehagyott beírás visszatöltése a frissen olvasott napra
import { sajatMentes } from "./csomag.js";
import { alvAllas, azonosResz } from "./ki_csinalta.js";
import { ujSzerkesztes } from "./szerkesztes.js";

/**
 * Ha a szerveren azóta más áll, a beírás a RÉGI alapjával marad meg: így látszik, de a mentése ütközést kap, és nem írja felül
 * a másik ember munkáját. A cégek részét külön nézzük: a gép azt a nap bélyege nélkül is átírhatja.
 * `alvLatott`: a cégek része megnyitáskor (`nap_ir_alv` ezt veti össze); kikapcsolt választásnál null, és a piszkozat választásai is kimaradnak.
 */
export function visszatolt(olvasott, p, datum, alvValaszt) {
  const friss = alvValaszt ? alvAllas(olvasott.tetelek, datum) : null;
  if (!p) return { olvasott: { ...olvasott, alvLatott: friss }, sz: ujSzerkesztes(olvasott.nap), fuggok: [] };
  const kozben = JSON.stringify(olvasott.fejlec?.modositva ?? null) !== JSON.stringify(p.fejlec?.modositva ?? null);
  const mienk = kozben ? p.fuggok.find((x) => sajatMentes(olvasott.fejlec, x)) : null;
  const latott = friss && Object.fromEntries(Object.entries({ ...friss, ...p.alvLatott, ...mienk?.p_alv_latott, ...mienk?.p_alv }).filter(([id]) => id in friss));
  const idk = new Set([...p.nap.tetelek, ...p.eredeti.tetelek].map((r) => r.tetel_id));
  const masCeg = Object.entries(latott ?? {}).some(([id, v]) => idk.has(id) && !azonosResz(v, friss[id]));
  const sz = (alap, nap = p.nap) => ujSzerkesztes(alap, nap, p.alap, (p.alv ?? []).filter(([id]) => friss && id in friss), p.cserek, p.csereElott);
  if ((kozben && !mienk) || masCeg) {
    // Csak a cég része más: a fejlécben álló név nem feltétlenül azé, aki átírta, ezért nem nevezzük meg.
    return { olvasott: { ...olvasott, fejlec: p.fejlec, nap: p.eredeti, alvLatott: latott }, sz: sz(p.eredeti), fuggok: p.fuggok, utkozes: kozben && !mienk ? olvasott.fejlec ?? {} : {} };
  }
  // Új sor a mai árat kapja: ha a tétel árát a beírás félbehagyása után javították, a napra is a javított ár való.
  const rogzitett = new Set(olvasott.nap.tetelek.map((r) => r.tetel_id)), arak = new Map(olvasott.tetelek.map((t) => [t.id, t.egysegar]));
  const nap = { ...p.nap, tetelek: p.nap.tetelek.map((r) => (rogzitett.has(r.tetel_id) || arak.get(r.tetel_id) == null ? r : { ...r, egysegar: arak.get(r.tetel_id) })) };
  return { olvasott: { ...olvasott, alvLatott: friss }, sz: sz(olvasott.nap, nap), fuggok: mienk ? [] : p.fuggok };
}
