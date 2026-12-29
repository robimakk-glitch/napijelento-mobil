// src/shared/services/nap_szerver.js
// A NAP OLVASÁSA ÉS MENTÉSE. A `kapcsolat` két művelete: `get(vegpont)` → sorok, `rpc(nev, parameterek)` → válasz;
// mindkettő KIVÉTELT dob, ha a kérés nem sikerült. Így a megszakadt kérés sosem látszik üres napnak.
// A jogosultságot a szerver (RLS, `lathat_munka`) ellenőrzi, itt nincs és ne is legyen.
import { mentesiCsomag, mentoNeve, sajatMentes } from "../nap/csomag.js";
import { uresNap } from "../nap/ujjlenyomat.js";
import { SzerverHiba } from "./kapcsolat.js";

const LAP = 1000;                                    // a szerver ennyi sor fölött CSENDBEN levágná a választ

/** Minden sor, lapozva. Üres lapig kér, mert a szerver korlátja `LAP`-nál kisebb is lehet. */
export async function lapozva(kapcsolat, vegpont) {
  const sorok = [];
  for (;;) {
    const lap = await kapcsolat.get(`${vegpont}&order=id&limit=${LAP}&offset=${sorok.length}`);
    if (!Array.isArray(lap)) throw new SzerverHiba("szerver", "Váratlan válasz a szervertől.");
    if (!lap.length) return sorok;
    sorok.push(...lap);
  }
}

export async function fejlecOlvas(kapcsolat, szuro) {
  const sorok = await kapcsolat.get(`nap?${szuro}&select=ujjlenyomat,modositva,modositotta_nev,torolve`);
  if (!Array.isArray(sorok)) throw new SzerverHiba("szerver", "Váratlan válasz a szervertől.");
  return sorok[0] ?? null;
}

/**
 * A munka tételei: `koltsegvetes` az élők (választani csak ezt lehet), `tetelek` a töröltekkel együtt, mert régi nap
 * hivatkozhat rájuk, és a nevük meg a díjuk is kell. Ahol az `sql/38` még nem futott le, ott a részben kiadott tétel
 * két oszlopa hiányzik (gépi párja: `kesobbi`). Minden olvasáskor újra megpróbáljuk, mert közben lefuthat.
 */
export async function tetelekOlvas(kapcsolat, munka, tobb = "") {
  const alap = `tetel?munka_id=eq.${encodeURIComponent(munka)}` +
    "&select=id,tetelszam,megnevezes,mennyiseg,egyseg,egysegar,korabbi,szekcio,torolve,alvallalkozo,alv_dij" + tobb;
  let sorok;
  try { sorok = await lapozva(kapcsolat, `${alap},alv_resz,alv_napok`); } catch (e) {
    if (e.reszlet !== "42703") throw e;              // 42703: nincs ilyen oszlop
    sorok = await lapozva(kapcsolat, alap);
  }
  return {
    tetelek: sorok,
    koltsegvetes: sorok.filter((t) => !t.torolve),
    nevek: new Map(sorok.map((t) => [t.id, [t.tetelszam, t.megnevezes]])),
  };
}

/** Elvett hozzáférésnél a szerver nem hibát ad, hanem ÜRES listát: ezt nem szabad üres napnak hinni. */
export async function munkaOlvas(kapcsolat, munka) {
  const sorok = await kapcsolat.get(`munka?id=eq.${encodeURIComponent(munka)}&select=id,megnevezes,rezsi_szazalek,allapot`);
  if (!sorok?.length) throw new SzerverHiba("nincs_jog", "Ez a munka nem érhető el: törölték, vagy már nincs hozzá jogod.");
  return sorok[0];
}

export const napSzuro = (munka, datum) =>
  `munka_id=eq.${encodeURIComponent(munka)}&datum=eq.${encodeURIComponent(datum)}`;

/**
 * Egy nap a szerverről. ⚠ A FEJLÉC AZ ELSŐ kérés, a sorok csak utána: ha közben más ment, a régi bélyeggel a mentés
 * ütközést kap. Fordított sorrendben a régi sorokat írnánk vissza az új bélyeggel, és a másik munkája elveszne.
 * A végén újra megnézzük a fejlécet: ha változott, a sorok vegyesek lehetnek, ezért egyszer újraolvassuk.
 */
export async function napOlvas(kapcsolat, munka, datum, ujra = true) {
  const szuro = napSzuro(munka, datum);
  const fejlec = await fejlecOlvas(kapcsolat, szuro);
  const [tetelek, koltsegek, brigad, torzs, munkaSor] = await Promise.all([
    lapozva(kapcsolat, `napi_tetel?${szuro}&select=tetel_id,mennyiseg,egysegar`),
    lapozva(kapcsolat, `napi_koltseg?${szuro}&select=kategoria_id,megnevezes,mennyiseg,egysegar,egyseg,ertek`),
    lapozva(kapcsolat, `brigad_nap?${szuro}&select=egyseg,nev,kategoria_id,megnevezes,ora`),
    tetelekOlvas(kapcsolat, munka),
    munkaOlvas(kapcsolat, munka),                    // a sorokkal együtt kérdezzük, nem előre
  ]);
  if (JSON.stringify(await fejlecOlvas(kapcsolat, szuro)) !== JSON.stringify(fejlec)) {
    if (ujra) return napOlvas(kapcsolat, munka, datum, false);
    throw new SzerverHiba("szerver", "Ezt a napot épp most módosítják. Próbáld újra egy perc múlva.");
  }
  const nap = { tetelek, koltsegek, brigad };
  if (fejlec?.ujjlenyomat && !fejlec.torolve && uresNap(nap)) throw new SzerverHiba("szerver", "A nap sorai nem jöttek meg. Próbáld újra.");
  return { munka: munkaSor, fejlec, nap, ...torzs };
}

/**
 * A csomag a tételek FRISS nevével készül. A nap zárja a költségvetést nem védi: ha megnyitás óta átneveztek vagy
 * töröltek egy tételt, a régi névvel számolt ujjlenyomat hamis lenne, és a gépek körbe-körbe töltenék a napot.
 */
export async function mentesreKeszit(kapcsolat, adatok) {
  const torzs = await tetelekOlvas(kapcsolat, adatok.munka);
  return mentesiCsomag({ ...adatok, olvasott: { ...adatok.olvasott, ...torzs } });
}

/**
 * Mentés. Visszaad: { allapot: "mentve" | "utkozes" | "nem_ment", ok_kod? }. Hálózati hibánál kivételt dob, és a
 * hívó UGYANAZT a `csomag`-ot adja vissza az ismétléshez, különben a saját mentésünk ütközésnek látszana.
 */
export async function csomagKuld(kapcsolat, csomag) {
  if (!csomag.ok) return { allapot: "nem_ment", ok_kod: csomag.ok_kod };
  const p = csomag.parameterek;
  const valasz = await kapcsolat.rpc(mentoNeve(p), p);
  if (valasz === "ok") return { allapot: "mentve" };
  if (valasz !== "utkozes") throw new SzerverHiba("szerver", "Váratlan válasz a szervertől.");
  const fejlec = await fejlecOlvas(kapcsolat, napSzuro(p.p_munka, p.p_datum));
  return { allapot: sajatMentes(fejlec, p) ? "mentve" : "utkozes" };
}
