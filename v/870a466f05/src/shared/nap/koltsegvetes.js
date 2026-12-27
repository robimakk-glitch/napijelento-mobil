// src/shared/nap/koltsegvetes.js
// A KÖLTSÉGVETÉS SZERKESZTÉSÉNEK SZABÁLYAI – képernyő és hálózat nélkül: hova kerül az új tétel, mit fogadunk el, mennyi a készültség.
// A számozás a gépi `kv_felvetel.kovetkezo_tsz` és `ui_kv_szerk._ksz_uj_sorok_szamoz` elve: meglévő tétel számához nem nyúlunk.
import { szakaszok, szekcioBont, szekcioFejlec, tetelszamSorrend } from "./megjelenites.js";
import { szamBe } from "./szerkesztes.js";
import { sima } from "./szoveg.js";
import { nevTiszta } from "./uj_tetel.js";

const POT = "Pótmunka", VEG = /^(.+\.)(\d+)$/, KET = /^\d+\.\d+$/, HAROM = /^\d+\.\d+\.\d+$/;
const tsz = (t) => String(t.tetelszam ?? "").trim();

/** A választható szakaszok: [{ szekcio, cim }], elöl a pótmunkáé; `szekcio: null`, ha azt most kell nyitni. */
export function valaszthatok(koltsegvetes) {
  const ki = new Map();
  for (const { tetelek: [t] } of szakaszok(koltsegvetes)) if (szekcioBont(t.szekcio)[1] && !ki.has(t.szekcio)) ki.set(t.szekcio, szekcioFejlec(t.szekcio, t.tetelszam).filter(Boolean).join(" – "));
  const mind = [...ki].map(([szekcio, cim]) => ({ szekcio, cim }));
  const pot = mind.filter((s) => sima(szekcioFejlec(szekcioBont(s.szekcio)[1], "")[1]) === sima(POT)).at(-1);
  return [pot ?? { szekcio: null, cim: `${POT} (új szakasz)` }, ...mind.filter((s) => s !== pot)];
}

/**
 * Az új tétel helye: { szekcio, tetelszam }. `tetelek`: a TÖRÖLTEKKEL együtt, hogy egy régi szám ne kerüljön új tételre.
 * ⚠ Excelből töltött (nem csupa kétszintű) költségvetésbe kétszintű szám nem kerülhet: attól a gépi program az egészet átszámozná.
 */
export function helye(tetelek, szekcio) {
  const elok = tetelek.filter((t) => !t.torolve);
  if (szekcio !== null) {
    const elotag = elok.filter((t) => t.szekcio === szekcio).sort((a, b) => tetelszamSorrend(a.tetelszam, b.tetelszam)).map((t) => VEG.exec(tsz(t))?.[1]).filter(Boolean).at(-1);
    if (!elotag) return { szekcio, tetelszam: null };
    return { szekcio, tetelszam: `${elotag}${Math.max(...tetelek.map((t) => VEG.exec(tsz(t))).filter((m) => m?.[1] === elotag).map((m) => Number(m[2]))) + 1}` };
  }
  const elso = Math.max(0, ...tetelek.map((t) => Number(/^\d+(?=[.\-/]|$)/.exec(tsz(t))?.[0] ?? 0))) + 1;
  const szamozott = elok.filter(tsz), alap = szamozott.filter((t) => !(szekcioBont(t.szekcio)[0] && HAROM.test(tsz(t))));
  const kezi = !szamozott.length || (alap.length > 0 && alap.every((t) => KET.test(tsz(t))));
  return kezi ? { szekcio: POT, tetelszam: `${elso}.1` } : { szekcio: `${POT} – ${POT}`, tetelszam: `${elso}.1.1` };
}

/** Miért nem vehető fel? "" = felvehető. Azonos szám és név mellett a gépi szinkron nem tudná szétválasztani a két tételt. */
export function utkozoNev(tetelek, hely, nev, potmunka) {
  const azonos = tetelek.filter((t) => !t.torolve && sima(nevTiszta(t.megnevezes)) === sima(nev));
  if (azonos.some((t) => t.szekcio === hely.szekcio && Boolean(t.potmunka) === potmunka)) return "Ebben a szakaszban már van ilyen nevű tétel. A mennyiségét és az árát a Költségvetés lapon, a Javítás gombbal írhatod át.";
  if (!hely.tetelszam && azonos.some((t) => !tsz(t))) return "Már van ilyen nevű, sorszám nélküli tétel. Adj meg kicsit más nevet, hogy meg lehessen különböztetni őket.";
  return "";
}

/** A kitöltött „Új tétel” lap → { adat } vagy { mezo, hiba }. A 0 lehet, az üres mező nem (mint a gépen). */
export function ujEllenoriz({ nev, egyseg, menny, ar, szekcio, potmunka }) {
  const megnevezes = nevTiszta(nev), hiba = (mezo, szoveg) => ({ mezo, hiba: szoveg });
  if (!megnevezes) return hiba("nev", "Írd be a tétel nevét.");
  if (!nevTiszta(menny)) return hiba("menny", "Írd be a mennyiséget.");
  if (Number.isNaN(szamBe(menny))) return hiba("menny", "A mennyiség nem jó szám.");
  if (!nevTiszta(ar)) return hiba("ar", "Írd be az egységárat.");
  if (Number.isNaN(szamBe(ar))) return hiba("ar", "Az egységár nem jó szám.");
  return { adat: { megnevezes, egyseg: nevTiszta(egyseg) || null, mennyiseg: szamBe(menny), egysegar: szamBe(ar), szekcio, potmunka } };
}

/** Egy átírható szám: ha a mező szövege változatlan, az eredeti érték marad (a mező kevesebb tizedest tud, mint a szerver). */
export const mezoErtek = (szoveg, eredetiSzoveg, eredeti) => (szoveg.trim() === eredetiSzoveg ? eredeti : szoveg.trim() ? szamBe(szoveg) : NaN);

export const tetelErtek = (t) => (t.mennyiseg || 0) * (t.egysegar || 0);
export const vegosszeg = (koltsegvetes) => koltsegvetes.reduce((o, t) => o + tetelErtek(t), 0);

/** A munka készültsége %-ban, a szerver `dashboard_osszesito` képletével; költségvetés nélkül null. `napi`: MINDEN nap beírt sora. */
export function munkaKesz(tetelek, napi) {
  const elok = tetelek.filter((t) => !t.torolve), teljes = vegosszeg(elok), ar = new Map(tetelek.map((t) => [t.id, t.egysegar || 0]));
  if (!(teljes > 0)) return null;
  const kesz = elok.reduce((o, t) => o + (t.korabbi || 0) * (t.egysegar || 0), 0) + napi.reduce((o, r) => o + (r.mennyiseg || 0) * (r.egysegar ?? ar.get(r.tetel_id) ?? 0), 0);
  return (kesz / teljes) * 100;
}

/** Tételenként az eddig elkészült mennyiség: Map(id → mennyiség), a program előtti teljesítéssel együtt. */
export function elkeszult(tetelek, napi) {
  const ki = new Map(tetelek.map((t) => [t.id, t.korabbi || 0]));
  for (const r of napi) ki.set(r.tetel_id, (ki.get(r.tetel_id) ?? 0) + (r.mennyiseg || 0));
  return ki;
}
