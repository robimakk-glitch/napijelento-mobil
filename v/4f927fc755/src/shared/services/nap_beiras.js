// src/shared/services/nap_beiras.js
// A BEÍRÁSHOZ KELLŐ ADATOK (árlista, brigád, km-díj, előző nap) és a megszakadást tűrő mentés.
import { sajatMentes } from "../nap/csomag.js";
import { atvehetoSorok } from "../nap/szerkesztes.js";
import { SzerverHiba } from "./kapcsolat.js";
import { csomagKuld, fejlecOlvas, lapozva, mentesreKeszit, napSzuro } from "./nap_szerver.js";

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
  const [mintak, brigad, dijak, elozo] = await Promise.all([
    lapozva(kapcsolat, `koltseg_minta?${elo}&select=${MINTA_MEZOK}`),
    lapozva(kapcsolat, `brigad?${elo}&select=egyseg,nev,kategoria_id,megnevezes,me,csoport`),
    lapozva(kapcsolat, `km_dij?${elo}&select=kategoria,km,ar`),
    elozoNap(kapcsolat, m, datum),
  ]);
  return { mintak, brigad, dijak, elozo };
}

const MINTA_MEZOK = "kategoria_id,megnevezes,egysegar,egyseg,alap";
/**
 * Egy új sor a munka árlistájába; visszaadja, ami a szerveren áll. Ha ilyen nevű már van a csoportban (kolléga vagy a gép vette fel, vagy
 * a saját, válasz nélkül maradt kérésünk ment fel), a szerver egyediség-zárja megállít, és a MEGLÉVŐT adjuk vissza: így nem duplázódhat.
 * `sablonbol: false`: helyben felvett sor, a gépi szinkron teljes egészében viszi, a sablonfrissítés nem nyúl hozzá.
 */
export async function mintaFelvesz(kapcsolat, munka, sor) {
  try {
    const [uj] = await kapcsolat.felvesz("koltseg_minta", { ...sor, id: crypto.randomUUID(), munka_id: munka, alap: false, sablonbol: false }, MINTA_MEZOK);
    if (uj) return uj;
  } catch (hiba) { if (hiba.reszlet !== "23505") throw hiba; }
  // A nevet itt hasonlítjuk össze, nem a kérésben: idézőjel vagy vessző a névben ne rontsa el a szűrőt.
  const mind = await lapozva(kapcsolat, `koltseg_minta?munka_id=eq.${encodeURIComponent(munka)}&kategoria_id=eq.${sor.kategoria_id}&torolve=is.null&select=${MINTA_MEZOK}`);
  const van = mind.find((m) => m.megnevezes === sor.megnevezes);
  if (!van) throw new SzerverHiba("szerver", "A tételt közben más módosította.");
  return van;
}

/**
 * A nap cseréi az árlistán: az új tétel kapja meg a jelet, hogy új napon magától megjelenik, a régi elveszti (gépi `_alap_koveti_a_cseret`).
 * Előbb az új kap, csak utána veszít a régi: félbeszakadva inkább mindkettő látszik, mint egyik sem. Ismételhető: ami már jó, ahhoz nem nyúl.
 * Csak ez az egy oszlop megy, a látott bélyeghez kötve. Visszaadja azok nevét, amelyek közben lekerültek az árlistáról: ott a régi marad.
 */
export async function cserekIr(kapcsolat, munka, cserek) {
  const m = `munka_id=eq.${encodeURIComponent(munka)}`, kimaradt = [];
  const olvas = () => lapozva(kapcsolat, `koltseg_minta?${m}&torolve=is.null&select=id,kategoria_id,megnevezes,alap,modositva`);
  const sora = (mintak, kat, nev) => mintak.find((r) => r.kategoria_id === kat && r.megnevezes === nev);
  let mintak = await olvas();
  async function jel(kat, nev, alap) {
    for (let kor = 0; kor < 4; kor++) {
      const r = sora(mintak, kat, nev);
      if (!r) return false;
      if (Boolean(r.alap) === alap) return true;
      const belyeg = new Date(Math.max(Date.now(), (Date.parse(r.modositva) || 0) + 2)).toISOString();     // biztosan későbbi a látottnál
      const sorok = await kapcsolat.modosit(`koltseg_minta?id=eq.${encodeURIComponent(r.id)}&${m}&modositva=eq.${encodeURIComponent(r.modositva)}&torolve=is.null&select=id,alap`, { alap, modositva: belyeg });
      if (sorok?.length) { r.alap = alap; return true; }
      mintak = await olvas();                        // közben más írta át a sort: frissen újra
    }
    throw new SzerverHiba("szerver", "Az árlistát most nem tudtam átírni.");
  }
  const jok = [];
  for (const x of cserek) if (await jel(x.kat, x.uj, true)) jok.push(x); else kimaradt.push(x.uj);
  for (const x of jok) if (!jok.some((y) => y.kat === x.kat && y.uj === x.regi)) await jel(x.kat, x.regi, false);
  return kimaradt;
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
    if (p) { rajta = true; olvasott = { ...olvasott, fejlec, alvLatott: olvasott.alvLatott && { ...olvasott.alvLatott, ...p.p_alv_latott, ...p.p_alv }, nap: { tetelek: p.p_tetelek, koltsegek: p.p_koltsegek, brigad: p.p_brigad } }; }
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
