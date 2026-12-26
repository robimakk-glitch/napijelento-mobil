// src/shared/nap/osszegek.js
// A NAP ÖSSZEGEI – a gépi `logika.napi_bontas` és `alv_resz` MÁSOLATA. Ha ott változik a képlet, itt is kell.
// Fék: `tests/futtat.py` ugyanazokat a napokat a gépi kóddal is kiszámolja.

export const IDEGEN_SZOLG = 7;                       // a `kategoriak.py` pozíciója: ide megy az alvállalkozó díja

/** A rezsi `11.8` és `0.118` alakban is állhat ugyanarra. */
export function rezsiTort(ertek) {
  const r = parseFloat(String(ertek ?? "").replace(",", "."));
  return Number.isFinite(r) ? (r > 1 ? r / 100 : r) : 0;
}

/** A tételnek csak egy része van kiadva? */
export const reszben = (t) => Boolean(String(t.alvallalkozo ?? "").trim()) && t.alv_resz > 0 && t.alv_resz < 100;
/** Az egész tétel a cégé: a gépen üres (vagy 0, 100) a kiadott rész. */
export const egeszben = (t) => Boolean(String(t.alvallalkozo ?? "").trim()) && !reszben(t);
/** Amit aznapra beírtak a cégnek, vagy null. */
export function beirtResz(tetel, datum) {
  const napi = tetel.alv_napok?.[datum];
  return Number.isFinite(napi) && napi >= 0 ? napi : null;
}
/** A napi mennyiségből ennyi a cégé, részben kiadott tételnél. */
export const cegResz = (tetel, menny, beirt) => (beirt === null ? (menny * tetel.alv_resz) / 100 : Math.min(beirt, menny));

/** Az alvállalkozó aznapi mennyisége és díja egy tételből, vagy null. A fix díj a mennyiséggel arányos. */
export function alvallalkozo(tetel, mennyiseg, datum) {
  if (!tetel?.alv_dij || !tetel.mennyiseg) return null;
  const resz = tetel.alv_resz > 0 && tetel.alv_resz < 100 ? tetel.alv_resz : null;
  const beirt = resz ? beirtResz(tetel, datum) : null;
  const ove = resz ? cegResz(tetel, mennyiseg, beirt) : mennyiseg;
  const alap = resz && beirt !== null ? (ove * 100) / resz : mennyiseg;
  return { mennyiseg: ove, dij: (alap * tetel.alv_dij) / tetel.mennyiseg };
}

/** `osszesTetel`: a munka tételei a TÖRÖLTEKKEL együtt (a régi nap díja is számít), `rezsi`: a munka `rezsi_szazalek` mezője. */
export function napOsszegek({ nap, osszesTetel, rezsi, datum }) {
  const tetelek = new Map(osszesTetel.map((t) => [t.id, t]));
  const kategoriak = Array(12).fill(0), alvSorok = [];
  let bevetel = 0;
  for (const r of nap.tetelek) {
    const t = tetelek.get(r.tetel_id), menny = r.mennyiseg || 0;      // az épp elírt szám (NaN) se rontsa el az összeget
    bevetel += menny * (r.egysegar ?? t?.egysegar ?? 0);
    const alv = alvallalkozo(t, menny, datum);
    if (!alv) continue;
    kategoriak[IDEGEN_SZOLG] += alv.dij;
    if (alv.mennyiseg > 0) alvSorok.push({ tetel: t, ...alv });
  }
  for (const r of nap.koltsegek) if (r.kategoria_id in kategoriak) kategoriak[r.kategoria_id] += r.ertek || 0;
  const rezsiFt = bevetel * rezsiTort(rezsi);
  const kiadas = kategoriak.reduce((a, b) => a + b, 0) + rezsiFt;
  return { bevetel, kategoriak, alvSorok, rezsi: rezsiFt, kiadas, eredmeny: bevetel - kiadas };
}
