// src/shared/nap/ki_csinalta.js
// RÉSZBEN KIADOTT TÉTEL: „Mi · Cég · Mindkettő”, a gépi `nap_alvallalkozo` párja (`betolt`, `nap_ertek`, `_alv_ment`).
// A választás a tétel `alv_napok` mezőjébe kerül: { nap: ebből ennyi a cégé }. Ahol nincs beírva, ott a kiadott rész arányában számol.
// A kézi választás a `sz.alv`-ban áll (tétel → { valasz, kezi }); amíg nincs ilyen, a mentett nap vagy a legutóbbi választás érvényes.
import { beirtResz, cegResz, reszben } from "./osszegek.js";

export const MI = "mi", CEG = "ceg", MIND = "mind";
const KICSI = 1e-6;

const melyik = (ove, menny) => (ove <= KICSI ? MI : ove >= menny - KICSI ? CEG : MIND);
const mennyi = (nap, id) => nap.tetelek.find((r) => r.tetel_id === id)?.mennyiseg || 0;

/** `elozmeny`: a többi nap [[dátum, mennyiség], …] dátum szerint. `kezi` null: „Mindkettő”, de nincs beírva, mennyi (arányosan számol). */
export function kezdoValasz(t, datum, menny, elozmeny) {
  if (menny > 0) {                                   // rögzített nap: azt mutatja, ami mentve van
    const ove = beirtResz(t, datum);
    const valasz = ove === null ? MIND : melyik(ove, menny);
    return { valasz, kezi: valasz === MIND ? ove : null };
  }
  for (const [d, m] of [...elozmeny].reverse()) {    // új nap: a legutóbbi korábbi választás
    const ove = d < datum ? beirtResz(t, d) : null;
    if (ove !== null) return { valasz: melyik(ove, m), kezi: null };
  }
  return { valasz: MIND, kezi: null };
}

/** Ami az `alv_napok`-ba kerül; null: nincs beírva. */
export const napErtek = ({ valasz, kezi }, menny) => (!(menny > 0) ? null : valasz === MI ? 0 : valasz === CEG ? menny : kezi === null ? null : Math.min(kezi, menny));

/** `c`: { sz, datum, elozmeny }, ahogy a nap lapja tartja. */
export const valasza = (c, t) => c.sz.alv.get(t.id) ?? kezdoValasz(t, c.datum, mennyi(c.sz.eredeti, t.id), c.elozmeny instanceof Map ? c.elozmeny.get(t.id) ?? [] : []);

/** A tétel mostani értéke. Amihez nem nyúltak, az betűre a mentett marad, hogy a puszta megnyitás ne látsszon változásnak. */
function mostani(c, t) {
  const menny = mennyi(c.sz.nap, t.id);
  return !c.sz.alv.has(t.id) && menny === mennyi(c.sz.eredeti, t.id) ? beirtResz(t, c.datum) : napErtek(valasza(c, t), menny);
}

/** A tételek úgy, ahogy mentés után állnának: ezzel számol a nap összesítése. */
export function beirtTetelek(c, tetelek) {
  const napi = new Set(c.sz.nap.tetelek.map((r) => r.tetel_id));
  return tetelek.map((t) => (napi.has(t.id) && reszben(t) ? { ...t, alv_napok: { ...t.alv_napok, [c.datum]: mostani(c, t) } } : t));
}

/**
 * Mit kell felküldeni: { tétel: mennyiség | null }. `mindenkepp`: ami egy válasz nélkül maradt mentésben már elment; ezt akkor is
 * küldeni kell, ha közben visszaállt az eredetire. Ami a szerveren már így áll, azt a `mentesiCsomag` kihagyja.
 */
export function alvValtozas(c, tetelek, mindenkepp = []) {
  const idk = new Set([...c.sz.nap.tetelek, ...c.sz.eredeti.tetelek].map((r) => r.tetel_id)), ki = {};
  for (const t of tetelek) {
    if (!idk.has(t.id) || !reszben(t)) continue;
    const uj = mostani(c, t);
    if (mindenkepp.includes(t.id) || !azonosResz(uj, beirtResz(t, c.datum))) ki[t.id] = uj;
  }
  return ki;
}
/** A részben kiadott tételek aznapi, beírt értéke: { tétel: mennyiség | null }. */
export const alvAllas = (tetelek, datum) => Object.fromEntries(tetelek.filter(reszben).map((t) => [t.id, beirtResz(t, datum)]));
export const azonosResz = (a, b) => a === b || (a !== null && b !== null && Math.abs(a - b) <= KICSI);

/** Elírt mennyiség a „Mindkettő” mezőjében: ezekkel nem menthető a nap. */
export const hibasAlv = (sz) => [...sz.alv].filter(([id, a]) => a.valasz === MIND && Number.isNaN(a.kezi) && mennyi(sz.nap, id) > 0).map(([id]) => id);

/** Amire figyelni kell: { tobb } a kiadott rész fölött van ennyivel · { keves } a cégnek több van beírva, mint az aznapi mennyiség. */
export function alvFigyel(c, t) {
  const a = valasza(c, t), menny = mennyi(c.sz.nap, t.id);
  if (a.valasz === MIND && (a.kezi ?? 0) > menny + KICSI) return { keves: menny };
  if (!(c.elozmeny instanceof Map)) return {};
  const kiadott = ((t.mennyiseg || 0) * t.alv_resz) / 100;
  const tobbi = ((t.korabbi || 0) * t.alv_resz) / 100 + (c.elozmeny.get(t.id) ?? []).reduce((s, [d, m]) => s + cegResz(t, m, beirtResz(t, d)), 0);
  const tobb = tobbi + cegResz(t, menny, napErtek(a, menny)) - kiadott;
  return tobb > 0.005 ? { tobb, kiadott } : {};
}
