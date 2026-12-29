// src/shared/services/koltsegvetes.js
// A KÖLTSÉGVETÉS olvasása, új tétel felvétele és egy tétel mennyiségének, árának átírása. Törlés szándékosan nincs: az a gépen marad.
import { helye, utkozoNev } from "../nap/koltsegvetes.js";
import { SzerverHiba } from "./kapcsolat.js";
import { lapozva, munkaOlvas, tetelekOlvas } from "./nap_szerver.js";

const TOBB = ",potmunka,anyag_ar,dij_ar,modositva", MEZOK = `id,tetelszam,megnevezes,mennyiseg,egyseg,egysegar,korabbi,szekcio,torolve,alvallalkozo,alv_dij${TOBB}`;
const munkaja = (munka) => `munka_id=eq.${encodeURIComponent(munka)}`;

/** Minden nap beírt mennyisége, a rögzített árral: ebből számol a készültség. */
export const teljesitesOlvas = (kapcsolat, munka) => lapozva(kapcsolat, `napi_tetel?${munkaja(munka)}&select=tetel_id,mennyiseg,egysegar`);

export async function koltsegvetesOlvas(kapcsolat, munka) {
  const [munkaSor, { tetelek }, napi] = await Promise.all([munkaOlvas(kapcsolat, munka), tetelekOlvas(kapcsolat, munka, TOBB), teljesitesOlvas(kapcsolat, munka)]);
  return { munka: munkaSor, tetelek, napi };
}

/** Egy tétel, ahogy MOST a szerveren áll; null, ha nincs ilyen. */
export async function egyTetel(kapcsolat, munka, id) {
  const sorok = await kapcsolat.get(`tetel?id=eq.${encodeURIComponent(id)}&${munkaja(munka)}&select=${MEZOK}`);
  if (!Array.isArray(sorok)) throw new SzerverHiba("szerver", "Váratlan válasz a szervertől.");
  return sorok[0] ?? null;
}

/** Két telefon egy pillanatban ugyanazt vette fel? Egyik sem láthatta a másikat, ezért utólag nézzük. A tétel ekkor már fent van: a hiba itt nem hiba. */
async function ketszerVan(kapcsolat, munka, t) {
  try {
    const { tetelek } = await tetelekOlvas(kapcsolat, munka, TOBB);
    return utkozoNev(tetelek.filter((x) => x.id !== t.id && !x.torolve), t, t.megnevezes, t.potmunka) !== "";
  } catch (hiba) { console.error(hiba); return false; }
}

/**
 * Új tétel; visszaadja, ami a szerveren áll. `id`: az űrlapé, és ismétléskor is UGYANAZ: így az elveszett válasz utáni új próbálkozás
 * nem vesz fel második tételt (`mar: true`: már az előző felment). A számát közvetlenül a felvétel előtt, friss költségvetésből kapja.
 */
export async function tetelFelvesz(kapcsolat, munka, id, adat) {
  const { tetelek } = await tetelekOlvas(kapcsolat, munka, TOBB);
  let mar = tetelek.find((t) => t.id === id) ?? null;
  if (!mar) {
    const hely = helye(tetelek, adat.szekcio), gond = utkozoNev(tetelek, hely, adat.megnevezes, adat.potmunka);
    if (gond) throw new SzerverHiba("letezik", gond);
    try {
      const [uj] = await kapcsolat.felvesz("tetel", { ...adat, ...hely, id, munka_id: munka, korabbi: 0 }, MEZOK);
      if (uj) return { tetel: uj, mar: false, dupla: await ketszerVan(kapcsolat, munka, uj) };
    } catch (hiba) { if (hiba.reszlet !== "23505") throw hiba; }
    mar = await egyTetel(kapcsolat, munka, id);
  }
  if (!mar) throw new SzerverHiba("szerver", "A tétel felvétele nem sikerült. Próbáld újra.");
  if (mar.torolve) throw new SzerverHiba("letezik", "Ezt a tételt közben törölték a költségvetésből.");
  return { tetel: mar, mar: true };
}

const ugyanaz = (a, b) => (a.mennyiseg ?? null) === (b.mennyiseg ?? null) && (a.egysegar ?? null) === (b.egysegar ?? null);

/**
 * Egy tétel mennyiségének és árának átírása, a gépi `torzs_modositas.py` módján: csak a megváltozott oszlop megy, a látott bélyeghez kötve.
 * → { allapot: "mentve" | "valtozatlan" | "utkozes" | "torolt", tetel }. Ha közben csak más mezője változott (például a cég napi része),
 * a friss bélyeggel újra megy; ha a mennyisége vagy az ára, akkor nem írjuk felül.
 */
export async function tetelJavit(kapcsolat, munka, latott, uj) {
  if (ugyanaz(latott, uj)) return { allapot: "valtozatlan", tetel: latott };
  const mezok = {};
  if ((uj.mennyiseg ?? null) !== (latott.mennyiseg ?? null)) mezok.mennyiseg = uj.mennyiseg;
  // az anyag + díj bontás összege az ár: átírt ár mellett hamis lenne, a gép is törli
  if ((uj.egysegar ?? null) !== (latott.egysegar ?? null)) Object.assign(mezok, { egysegar: uj.egysegar, anyag_ar: null, dij_ar: null });
  let regi = latott;
  for (let kor = 0; ; kor++) {
    const belyeg = new Date(Math.max(Date.now(), (Date.parse(regi.modositva) || 0) + 2)).toISOString();     // biztosan későbbi a látottnál
    const sorok = await kapcsolat.modosit(`tetel?id=eq.${encodeURIComponent(regi.id)}&${munkaja(munka)}&modositva=eq.${encodeURIComponent(regi.modositva)}&torolve=is.null&select=${MEZOK}`, { ...mezok, modositva: belyeg });
    if (sorok?.length) return { allapot: "mentve", tetel: sorok[0] };
    const friss = await egyTetel(kapcsolat, munka, regi.id);
    if (!friss || friss.modositva === regi.modositva) throw new SzerverHiba("nincs_jog", "A tétel nem változott meg: már nincs jogod ehhez a munkához.");
    if (friss.torolve) return { allapot: "torolt", tetel: friss };
    if (ugyanaz(friss, uj)) return { allapot: "mentve", tetel: friss };      // a saját, válasz nélkül maradt mentésünk, vagy más is ezt írta
    if (kor > 2 || !ugyanaz(friss, latott)) return { allapot: "utkozes", tetel: friss };
    regi = friss;
  }
}
