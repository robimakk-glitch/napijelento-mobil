// src/shared/services/nap_beiras.js
// A BEÍRÁSHOZ KELLŐ ADATOK (árlista, brigád, km-díj, előző nap) és a megszakadást tűrő mentés.
import { sajatMentes } from "../nap/csomag.js";
import { atvehetoSorok } from "../nap/szerkesztes.js";
import { csomagKuld, fejlecOlvas, lapozva, mentesreKeszit, napSzuro } from "./nap_szerver.js";

const VISSZA = 40;                                   // ennyi korábbi tételsorból áll össze a „legutóbbi tételek"
const LEGUTOBBI = 8;

async function elozoNap(kapcsolat, m, datum) {
  const utolso = (tabla, szuro = "") => kapcsolat.get(`${tabla}?${m}&datum=lt.${datum}${szuro}&select=datum&order=datum.desc&limit=1`);
  const [[b], [k]] = await Promise.all([utolso("brigad_nap", "&ora=gt.0"), utolso("napi_koltseg", "&kategoria_id=in.(0,1,2,3,5)&mennyiseg=gt.0")]);
  const nap = [b?.datum, k?.datum].filter(Boolean).sort().at(-1);
  if (!nap) return null;
  const [brigad, koltsegek] = await Promise.all([
    lapozva(kapcsolat, `brigad_nap?${m}&datum=eq.${nap}&select=egyseg,nev,kategoria_id,megnevezes,ora`),
    lapozva(kapcsolat, `napi_koltseg?${m}&datum=eq.${nap}&select=kategoria_id,megnevezes,mennyiseg,egysegar,egyseg,ertek`)]);
  const elozo = { datum: nap, brigad, koltsegek }, van = atvehetoSorok(elozo);
  return van.brigad.length || van.koltsegek.length ? elozo : null;
}

export async function beirasOlvas(kapcsolat, munka, datum) {
  const m = `munka_id=eq.${encodeURIComponent(munka)}`, elo = `${m}&torolve=is.null`;
  const [mintak, brigad, dijak, regiek, elozo] = await Promise.all([
    lapozva(kapcsolat, `koltseg_minta?${elo}&select=kategoria_id,megnevezes,egysegar,egyseg,alap`),
    lapozva(kapcsolat, `brigad?${elo}&select=egyseg,nev,kategoria_id,megnevezes,me,csoport`),
    lapozva(kapcsolat, `km_dij?${elo}&select=kategoria,km,ar`),
    kapcsolat.get(`napi_tetel?${m}&datum=lt.${datum}&select=tetel_id&order=datum.desc,id&limit=${VISSZA}`),
    elozoNap(kapcsolat, m, datum),
  ]);
  return { mintak, brigad, dijak, elozo, legutobbi: [...new Set(regiek.map((r) => r.tetel_id))].slice(0, LEGUTOBBI) };
}

/** A TÖBBI nap beírt mennyiségei tételenként, dátum szerint: Map(tétel → [[dátum, mennyiség], …]). Ebből látszik, mennyi van hátra. */
export async function elozmenyOlvas(kapcsolat, munka, datum) {
  const sorok = await lapozva(kapcsolat, `napi_tetel?munka_id=eq.${encodeURIComponent(munka)}&select=tetel_id,datum,mennyiseg`), ki = new Map();
  for (const r of sorok.sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0))) {
    if (r.datum === datum || !r.mennyiseg) continue;
    if (!ki.has(r.tetel_id)) ki.set(r.tetel_id, []);
    ki.get(r.tetel_id).push([r.datum, r.mennyiseg]);
  }
  return ki;
}

/**
 * Mentés, megszakadt előzmények után is. `fuggok`: a korábbi, válasz nélkül maradt mentések paraméterei. Ha valamelyik
 * mégis felment, arra építünk rá, különben a SAJÁT mentésünk ütközésnek látszana. A hívó tartja meg a listát (a
 * piszkozatban is); a `rogzit()` a küldés ELŐTT fut, hogy a közben bezárt oldal is tudjon az elküldött mentésről.
 */
export async function napMent(kapcsolat, adatok, fuggok, rogzit = () => {}) {
  const szuro = napSzuro(adatok.munka, adatok.datum);
  let { olvasott } = adatok, rajta = false;
  async function felment() {
    const fejlec = await fejlecOlvas(kapcsolat, szuro);
    const p = fuggok.find((x) => sajatMentes(fejlec, x));
    if (p) { rajta = true; olvasott = { ...olvasott, fejlec, nap: { tetelek: p.p_tetelek, koltsegek: p.p_koltsegek, brigad: p.p_brigad } }; }
    return Boolean(p);
  }
  if (fuggok.length) await felment();
  for (let kor = 0; ; kor++) {
    const csomag = await mentesreKeszit(kapcsolat, { ...adatok, olvasott });
    if (!csomag.ok && csomag.ok_kod === "valtozatlan" && rajta) return { allapot: "mentve" };
    if (csomag.ok) { fuggok.push(csomag.parameterek); rogzit(); }
    const e = await csomagKuld(kapcsolat, csomag);    // kivételnél a csomag a `fuggok`-ban marad
    if (csomag.ok) fuggok.splice(fuggok.indexOf(csomag.parameterek), 1);
    // egy késve beérkezett korábbi mentésünk is okozhat ütközést
    if (e.allapot !== "utkozes" || kor || !fuggok.length || !await felment()) return e;
  }
}
