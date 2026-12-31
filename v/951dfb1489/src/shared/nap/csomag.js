// src/shared/nap/csomag.js
// A MENTÉS DÖNTÉSEI – hálózat és képernyő nélkül: mi mehet fel, milyen áron, és mit jelent a szerver válasza.
// A gépi párja: `nap_szerkeszto._ment` + `supabase_szinkron._fel`.
import { alvAllas, azonosResz } from "./ki_csinalta.js";
import { beirtResz, reszben } from "./osszegek.js";
import { ujjlenyomat, uresNap } from "./ujjlenyomat.js";

/** Napi tétel-sor. A NAPON már szereplő tétel a régi árát tartja, új sor a mai árat kapja. */
export function tetelSor(tetel, mennyiseg, eredetiNap) {
  const regi = eredetiNap.tetelek.find((r) => r.tetel_id === tetel.id);
  return { tetel_id: tetel.id, mennyiseg, egysegar: regi?.egysegar ?? tetel.egysegar };
}

/** Kiadás-sor az árlista egy sorából. `regi`: a napon már szereplő sor, ha azt írjuk át (a nap ára marad). */
export function koltsegSor(minta, mennyiseg, regi = null) {
  const egysegar = regi?.egysegar ?? minta.egysegar ?? 0;
  return {
    kategoria_id: minta.kategoria_id, megnevezes: minta.megnevezes, mennyiseg, egysegar,
    egyseg: regi?.egyseg || minta.egyseg || null, ertek: mennyiseg * egysegar,
  };
}

/** A −0 nem marad meg: a JSON és a szerver `0`-t tárol belőle, az ujjlenyomatban viszont `-0.0` lenne. */
const tiszta = (sorok) => sorok.map((r) => Object.fromEntries(
  Object.entries(r).map(([k, v]) => [k, Object.is(v, -0) ? 0 : v])));

const FUVAR = [" – futott km", " – mennyiség (t)"];   // a gépi `nap_kozos` utótagjai: a pár egyik sora 0-val is érvényes
const SZAMOK = { tetelek: ["mennyiseg", "egysegar"], koltsegek: ["mennyiseg", "egysegar", "ertek"], brigad: ["ora"] };
/** Elírt szám (NaN, undefined, szöveg) nem számíthat nullának: a sor némán eltűnne a napról. */
const hibasSzam = (nap) => Object.entries(SZAMOK).some(([f, mezok]) =>
  nap[f].some((r) => mezok.some((m) => r[m] !== null && !Number.isFinite(r[m]))));

const fuvarja = (r) => FUVAR.map((u) => (r.megnevezes ?? "").endsWith(u) && r.megnevezes.slice(0, -u.length)).find(Boolean);
const NULLA = {
  tetelek: (r) => !r.mennyiseg,
  koltsegek: (r, sorok) => !r.ertek && !(fuvarja(r) && sorok.some((x) => fuvarja(x) === fuvarja(r) && x.mennyiseg)),
  brigad: (r) => !r.ora,
};

/** Az új nullás sor kimarad: a tételnél és a kiadásnál a gép sem menti, a nullás órával pedig nincs mit tenni. Ami viszont már ÍGY állt a napon (pl. import), az marad. */
function nullakNelkul(fajta, sorok, eredeti) {
  const kulcs = (r) => JSON.stringify(Object.keys(r).sort().map((k) => [k, r[k]]));
  const volt = new Set(eredeti.map(kulcs));
  return tiszta(sorok).filter((r) => !NULLA[fajta](r, sorok) || volt.has(kulcs(r)));
}

/**
 * Van-e két olyan sor, amit a gép UGYANARRA a tételre fordítana? A gép a tételt a nevéről ismeri fel, azonos nevűek
 * közül az ár választ (`_valaszt_tetel`). Ha az sem dönt, az egész nap kimaradna a letöltésből, minden gépen.
 */
function osszeeso(tetelek, nevek, koltsegvetes) {
  const nev = (id) => JSON.stringify(nevek.get(id));
  const elo = new Set(koltsegvetes.map((t) => JSON.stringify([nev(t.id), t.egysegar])));
  const csoport = new Map();
  for (const r of tetelek) csoport.set(nev(r.tetel_id), [...(csoport.get(nev(r.tetel_id)) ?? []), r.egysegar]);
  // Törölt tételnek a gép csak akkor ad nevet, ha pontosan egy élő névrokona van (`terkep_a_napokhoz`).
  const elok = new Set(koltsegvetes.map((t) => t.id));
  if (tetelek.some((r) => !elok.has(r.tetel_id)
    && koltsegvetes.filter((t) => nev(t.id) === nev(r.tetel_id)).length > 1)) return true;
  return [...csoport].some(([n, arak]) => arak.length > 1
    && (new Set(arak).size < arak.length || arak.some((ar) => !elo.has(JSON.stringify([n, ar])))));
}

/** A nap úgy, ahogy fel is menne: a fölösleges nullás sorok nélkül. */
export const tisztitott = (szerkesztett, eredeti) =>
  Object.fromEntries(Object.keys(NULLA).map((f) => [f, nullakNelkul(f, szerkesztett[f], eredeti[f])]));

/** A bélyeg nem lehet régebbi annál, amit felülír: egy késő telefonóra miatt a gép a régi napot hinné újabbnak. */
function belyeg(latott, most) {
  const elozo = latott ? Date.parse(latott) : NaN;
  return new Date(Number.isNaN(elozo) ? most.getTime() : Math.max(most.getTime(), elozo + 1000)).toISOString();
}

/** A részben kiadott tételek napi értékei közül az, ami a szerver FRISS tételén még nem így áll. */
function alvKuldendo(alv, tetelek, datum) {
  const friss = new Map(tetelek.map((t) => [t.id, t]));
  return Object.fromEntries(Object.entries(alv).filter(([id, v]) => friss.has(id) && reszben(friss.get(id)) && !azonosResz(v, beirtResz(friss.get(id), datum))));
}

/** A mentő függvény: a cég részével együtt csak a `nap_ir_alv` (sql/39) tud menteni, egy tranzakcióban. */
export const mentoNeve = (parameterek) => (parameterek.p_alv ? "nap_ir_alv" : "nap_ir");

/**
 * A `nap_ir` paraméterei, vagy az ok, amiért nem mentünk:
 *   valtozatlan – nincs mit menteni · ures – az üres napot a gépek TÖRLÉSNEK vennék · hianyos_tetel – olyan tétel,
 *   aminek nem ismerjük a nevét: az ujjlenyomat hamis lenne, ezért az egész nap marad · torolt_tetel – új sor közben
 *   törölt tételre · hibas_szam – elírt szám, semmi nem megy fel · azonos_tetel – két sort a gép nem tudna szétválasztani (ld. `osszeeso`).
 * `olvasott`: a `napOlvas` eredménye FRISS tételekkel (`mentesreKeszit`), `uj`: a szerkesztett nap ugyanabban az alakban,
 * `alv`: a cégek aznapi része (`alvValtozas`), `olvasott.alvLatott`: ugyanez megnyitáskor (`alvAllas`), kikapcsolt választásnál null; ha csak ez változott, a nap ujjlenyomata ugyanaz marad, a bélyege új.
 */
export async function mentesiCsomag({ munka, datum, olvasott, uj: szerkesztett, alv = {}, kiNev, most = new Date() }) {
  const { fejlec, nap: eredeti, nevek, koltsegvetes } = olvasott;
  if (hibasSzam(szerkesztett)) return { ok: false, ok_kod: "hibas_szam" };
  const uj = tisztitott(szerkesztett, eredeti);
  if (uresNap(uj)) return { ok: false, ok_kod: uresNap(eredeti) ? "valtozatlan" : "ures" };
  if (uj.tetelek.some((r) => !nevek.has(r.tetel_id))) return { ok: false, ok_kod: "hianyos_tetel" };
  const hasznalhato = new Set([...koltsegvetes.map((t) => t.id), ...eredeti.tetelek.map((r) => r.tetel_id)]);
  if (uj.tetelek.some((r) => !hasznalhato.has(r.tetel_id))) return { ok: false, ok_kod: "torolt_tetel" };
  const [regiUjj, ujj] = [await ujjlenyomat(eredeti, nevek), await ujjlenyomat(uj, nevek)];
  const kiadott = alvKuldendo(alv, olvasott.tetelek ?? [], datum), vanAlv = Object.keys(kiadott).length > 0;
  if (regiUjj === ujj && !vanAlv) return { ok: false, ok_kod: "valtozatlan" };
  // A cégek részét a nap bélyege nem védi, mert a gép külön írja: a szerver a megnyitáskor látott értéket is összeveti.
  const napi = new Set([...uj.tetelek, ...eredeti.tetelek].map((r) => r.tetel_id)), frissek = alvAllas(olvasott.tetelek ?? [], datum);
  const latott = Object.fromEntries(Object.entries(olvasott.alvLatott ?? {}).filter(([id]) => id in frissek && (napi.has(id) || id in kiadott)));
  if (osszeeso(uj.tetelek, nevek, koltsegvetes)) return { ok: false, ok_kod: "azonos_tetel" };
  return {
    ok: true,
    parameterek: {
      p_munka: munka, p_datum: datum, p_ujjlenyomat: ujj,
      p_modositva: belyeg(fejlec?.modositva, most),
      p_latott: fejlec?.modositva ?? null,           // VÁLTOZATLANUL, ahogy a szerver adta: ez az optimista zár
      p_tetelek: uj.tetelek.map(({ tetel_id, mennyiseg, egysegar }) => ({ tetel_id, mennyiseg, egysegar })),
      p_koltsegek: uj.koltsegek.map(({ kategoria_id, megnevezes, mennyiseg, egysegar, egyseg, ertek }) =>
        ({ kategoria_id, megnevezes, mennyiseg, egysegar, egyseg, ertek })),
      p_brigad: uj.brigad.map(({ egyseg, nev, kategoria_id, megnevezes, ora }) =>
        ({ egyseg, nev, kategoria_id, megnevezes, ora })),
      p_naplo: [{ idopont: most.toISOString(), ki_nev: kiNev,
        esemeny: uresNap(eredeti) ? "Rögzítette a napot" : "Módosította a napot" }],
      p_torles: false, p_ki_nev: kiNev, ...(Object.keys(latott).length > 0 && { p_alv: kiadott, p_alv_latott: latott }),
    },
  };
}

/**
 * Az elküldött csomag fent van-e? Megszakadt válasz után az ismételt mentés „ütközést" kapna a SAJÁT mentésünkre:
 * ha a szerveren a mi ujjlenyomatunk és bélyegünk áll, az a mi mentésünk.
 */
export function sajatMentes(fejlec, parameterek) {
  return Boolean(fejlec) && !fejlec.torolve && fejlec.ujjlenyomat === parameterek.p_ujjlenyomat
    && Date.parse(fejlec.modositva) === Date.parse(parameterek.p_modositva);
}
