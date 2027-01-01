// src/shared/nap/szerkesztes.js
// A NAP BEÍRÁSA – képernyő és hálózat nélkül. A gépi párja: `nap_szerkeszto_adat`, `brigad_valaszto`, `brigad_jel`,
// `kiadas_kartya` (fuvar). A szerkesztett nap ugyanabban az alakban áll, ahogy a szerver adja.
// Elv: a rögzített sor a SAJÁT árát tartja, új sor a mai árat kapja; ami visszaáll az eredetire, az betűre az eredeti.
import { koltsegSor, tetelSor, tisztitott } from "./csomag.js";
import { hibasAlv } from "./ki_csinalta.js";
import { kodpontSorrend, napSzoveg } from "./ujjlenyomat.js";

export const IDEGEN_FUVAR = 6;
const GEPEK = [2, 3, 5];                             // saját gép, bérgép, saját jármű
const ATVETT = [0, 1, ...GEPEK];                     // az előző napból csak bér és gép jön, anyag és fuvar nem
export const FUVAR_KM = " – futott km", FUVAR_TO = " – mennyiség (t)";
export const MAX_FUVAR = 2;                          // a gépi lap is ennyit tud megjeleníteni
const TURES = 1e-6;
/** Python `round(v, 3)`: pontos felezőnél (csak k/16 lehet az, páratlan k-val) a páros számjegy felé. */
function kerek(v) {
  const felezo = Number.isInteger(v * 16) && (v * 16) % 2 !== 0, le = Math.floor(v * 1000);
  return felezo ? (le % 2 ? le + 1 : le) / 1000 : Number(v.toFixed(3));
}
const masol = (nap) => ({ tetelek: nap.tetelek.map((r) => ({ ...r })), koltsegek: nap.koltsegek.map((r) => ({ ...r })), brigad: nap.brigad.map((r) => ({ ...r })) });

/** `alap`: a bérsorok állása a brigád első módosítása előtt (ld. `brigadIr`). `alv`: a kézi „Mi · Cég · Mindkettő” választások (`ki_csinalta.js`). `cserek`: ld. `koltsegCsere`. */
export const ujSzerkesztes = (eredeti, nap = eredeti, alap = [], alv = [], cserek = [], csereElott = []) => ({ eredeti, nap: masol(nap), alap: new Map(alap), alv: new Map(alv), cserek: [...cserek], csereElott: new Map(csereElott) });

/** Beírt szöveg → szám: 0–1 milliárd, 3 tizedes, mint a gépi mező. Üres = 0, értelmezhetetlen = NaN (nem 0!). */
export function szamBe(szoveg) {
  const t = String(szoveg).replace(/\s/g, "").replace(",", ".");
  if (!t) return 0;
  const v = /^(\d+\.?\d*|\.\d+)$/.test(t) ? kerek(Number(t)) : NaN;
  return v <= 1e9 ? v : NaN;
}

const nevReszek = (nev) => String(nev ?? "").split(/(\d+)/).filter(Boolean).map((p) => (/^\d+$/.test(p) ? Number(p)
  : [p.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, ""), p.toLowerCase()]));
/** Nevek emberi rendje, a gépi `nev_kulcs`: az AC 4 az AC 11 előtt, az Építésvezető az E-nél. */
export function nevSorrend(a, b) {
  const x = nevReszek(a), y = nevReszek(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const [szamX, szamY] = [typeof x[i] === "number", typeof y[i] === "number"];
    if (szamX !== szamY) return szamX ? -1 : 1;
    const d = szamX ? x[i] - y[i] : kodpontSorrend(x[i][0], y[i][0]) || kodpontSorrend(x[i][1], y[i][1]);
    if (d) return d;
  }
  return x.length - y.length;
}

// ── Bevétel
export function tetelIr(sz, tetel, mennyiseg) {
  const i = sz.nap.tetelek.findIndex((r) => r.tetel_id === tetel.id), volt = sz.eredeti.tetelek.find((r) => r.tetel_id === tetel.id);
  if (i < 0) sz.nap.tetelek.push(tetelSor(tetel, mennyiseg, sz.eredeti));
  else sz.nap.tetelek[i] = volt && (volt.mennyiseg ?? 0) === mennyiseg ? { ...volt } : { ...sz.nap.tetelek[i], mennyiseg };
}

// ── Kiadás
const azonos = (kat, nev) => (r) => r.kategoria_id === kat && r.megnevezes === nev;
export const elsoSor = (nap, kat, nev) => nap.koltsegek.findIndex(azonos(kat, nev));
/** Az `i.` sor eredetije: ugyanaz a név, ugyanannyiadik előfordulás (egy napon két azonos nevű sor is állhat). */
function eredetije(sz, i) {
  const r = sz.nap.koltsegek[i], e = azonos(r.kategoria_id, r.megnevezes);
  return sz.eredeti.koltsegek.filter(e)[sz.nap.koltsegek.slice(0, i).filter(e).length] ?? null;
}

function sorIr(sz, i, minta, mennyiseg) {
  if (i < 0) {                                       // csere után újra felvett tétel is a nap rögzített árát kapja, ha az egysége azóta is ugyanaz: a mező mellett az árlistáé áll
    const regi = sz.eredeti.koltsegek.find((r) => azonos(minta.kategoria_id, minta.megnevezes)(r) && (r.egyseg || null) === (minta.egyseg || null));
    sz.nap.koltsegek.push(regi && (regi.mennyiseg ?? 0) === mennyiseg ? { ...regi } : koltsegSor(minta, mennyiseg, regi)); return;
  }
  const r = sz.nap.koltsegek[i], volt = eredetije(sz, i);
  if (volt && (volt.mennyiseg ?? 0) === mennyiseg) { sz.nap.koltsegek[i] = { ...volt }; return; }
  const egysegar = r.egysegar ?? (volt?.mennyiseg ? volt.ertek / volt.mennyiseg : minta.egysegar);
  sz.nap.koltsegek[i] = koltsegSor(minta, mennyiseg, { egysegar, egyseg: r.egyseg });
}

/** Kézi beírás. `i`: a sor helye a napon, vagy −1, ha még nincs rajta; `minta`: az árlista sora. */
export function koltsegIr(sz, i, minta, mennyiseg) {
  const kulcs = JSON.stringify([minta.kategoria_id, minta.megnevezes]), elso = elsoSor(sz.nap, minta.kategoria_id, minta.megnevezes);
  if (i === elso) {                                  // a brigád is az első azonos nevű sorba ír
    const volt = sz.alap.get(kulcs)?.regi ?? null, elotte = sz.nap.koltsegek[i]?.mennyiseg;
    // kivett brigád után a megmaradt rész kézi marad (`regi` 0), és a brigád visszatételekor hozzáadódik
    const regi = brigadOssz(sz.nap, minta.kategoria_id, minta.megnevezes) ?? (volt === 0 || (volt !== null && elotte) ? 0 : null);
    if (regi === null) sz.alap.delete(kulcs); else sz.alap.set(kulcs, { menny: mennyiseg, regi });
  }
  sorIr(sz, i, minta, mennyiseg);
}

// ── Csere: más gép vagy tétel egy sor helyén (gépi `_alap_koveti_a_cseret`)
const csoporte = (sz, kat) => sz.cserek.filter((x) => x.kat === kat);
/** Az új napon magától megjelenő (`alap`) tételek nevei, a még nem mentett cserékkel. Ami közben lekerült az árlistáról, az nem vehet át helyet. */
export function allandok(sz, mintak, kat) {
  const elo = new Set(mintak.filter((m) => m.kategoria_id === kat).map((m) => m.megnevezes)), cserek = csoporte(sz, kat).filter((x) => elo.has(x.uj));
  const ki = new Set(mintak.filter((m) => m.kategoria_id === kat && m.alap).map((m) => m.megnevezes));
  for (const x of cserek) ki.delete(x.regi);
  for (const x of cserek) ki.add(x.uj);
  return ki;
}
const brigadbol = (nap, kat, nev) => nap.brigad.some((r) => azonos(kat, nev)(r) && beirt(r.ora));
/** A brigád az első azonos nevű sorba ír: amíg óra van rajta, a sor nem cserélhető, mert a brigád visszahozná a régit. */
export const brigadSora = (sz, i, kat, nev) => i === elsoSor(sz.nap, kat, nev) && brigadbol(sz.nap, kat, nev);
/** Régi, importált sor: összege van, mennyisége nincs. Cserénél az összeg elveszne. */
export const csakOsszeg = (sz, i) => i >= 0 && !beirt(sz.nap.koltsegek[i].mennyiseg) && beirt(sz.nap.koltsegek[i].ertek);
const lancban = (sz, kat, nev) => (sz.csereElott.get(JSON.stringify([kat, nev]))?.lanc ?? []).map((x) => x.sor);
/** Amire a `regiNev` cserélhető: az árlista minden sora, amibe ma még nincs beírva semmi. A már kint lévő üres állandó is, mint a gépen. */
export function cserelhetok(sz, mintak, kat, regiNev) {
  const foglalt = new Set(sz.nap.koltsegek.filter((r) => r.kategoria_id === kat && (beirt(r.mennyiseg) || beirt(r.ertek))).map((r) => r.megnevezes)), ki = new Map();
  for (const m of [...mintak, ...lancban(sz, kat, regiNev)]) {        // amiről most cseréltek, arra akkor is vissza lehet, ha már nincs az árlistán
    if (m.kategoria_id !== kat || !m.megnevezes || m.megnevezes === regiNev || ki.has(m.megnevezes) || foglalt.has(m.megnevezes) || fuvarBont(m) || brigadbol(sz.nap, kat, m.megnevezes)) continue;
    ki.set(m.megnevezes, m);
  }
  return [...ki.values()].sort((a, b) => nevSorrend(a.megnevezes, b.megnevezes));
}
/** Beírt mennyiség nem kerülhet ár nélküli tételre: mentéskor a sor kimaradna, és a mennyiség elveszne. */
export const arHianya = (sz, i, uj) => i >= 0 && beirt(sz.nap.koltsegek[i].mennyiseg) && !uj.egysegar && !sz.eredeti.koltsegek.find(azonos(uj.kategoria_id, uj.megnevezes))?.egysegar
  && !lancban(sz, uj.kategoria_id, sz.nap.koltsegek[i].megnevezes).some((r) => r.megnevezes === uj.megnevezes && r.mennyiseg && (r.egysegar || r.ertek));
/**
 * Az `i.` sor (−1: még üres, állandó tétel) helyére `uj` kerül, mai áron; a beírt mennyiség marad, óra és nap között átszámolva.
 * Állandó tételnél a csere megjegyzendő (`cserek`): a nap mentése után az árlistán is átkerül a jel. Egyszeri tételnél csak a nap változik. Hamis, ha a csere nem lehetséges (`arHianya`, `csakOsszeg`).
 */
export function koltsegCsere(sz, i, regi, uj, mintak, datum) {
  const { kategoria_id: kat, megnevezes: regiNev } = regi, ujNev = uj.megnevezes, r = sz.nap.koltsegek[i], eredeti = sz.eredeti.koltsegek.find(azonos(kat, ujNev));
  if (arHianya(sz, i, uj) || csakOsszeg(sz, i)) return false;
  const elo = (nev) => mintak.some(azonos(kat, nev));
  sz.cserek = sz.cserek.filter((x) => x.kat !== kat || elo(x.uj));      // ami közben lekerült az árlistáról, annak a cseréje sem él
  if (allandok(sz, mintak, kat).has(regiNev)) {
    // láncban az első és az utolsó számít, a visszacserélt nem csere; ha a cél amúgy is állandó volt, az a saját jogán marad (mint a gépen a két külön sor)
    const volt = csoporte(sz, kat).filter((x) => x.uj === regiNev).at(-1), jegyzet = { kat, regi: volt?.regi ?? regiNev, uj: ujNev };
    sz.cserek = [...sz.cserek.filter((x) => x !== volt), ...(jegyzet.regi === ujNev ? [] : [jegyzet])];
  }
  const kulcs = (nev) => JSON.stringify([kat, nev]), alap = sz.alap.get(kulcs(regiNev));
  for (const nev of [regiNev, ujNev]) sz.alap.delete(kulcs(nev));
  if (i < 0) return true;
  // `csereElott`: amíg a mennyiséget nem írják át, a lánc minden korábbi sora betűre visszahozható, és az átszámolás is az elsőből indul
  const elozo = sz.csereElott.get(kulcs(regiNev)), lanc = [...(elozo && Object.is(elozo.mennyiseg, r.mennyiseg) ? elozo.lanc : []), { sor: r, alap }];
  sz.csereElott.delete(kulcs(regiNev));
  const vissza = lanc.findIndex((x) => x.sor.megnevezes === ujNev), me = eredeti?.egyseg || uj.egyseg, { sor: elso } = lanc[0];
  const idos = (e) => ["óra", "nap"].includes(String(e ?? "").trim().toLowerCase());
  const mennyiseg = idos(elso.egyseg) && idos(me) ? atszamol(elso.mennyiseg, elso.egyseg, me, alapOra(datum)) : r.mennyiseg;
  let sor = eredeti && (eredeti.mennyiseg ?? 0) === mennyiseg ? { ...eredeti } : koltsegSor(uj, mennyiseg, eredeti);
  if (vissza >= 0) {
    sor = { ...lanc[vissza].sor };
    if (lanc[vissza].alap) sz.alap.set(kulcs(ujNev), lanc[vissza].alap);
  }
  const marad = vissza >= 0 ? lanc.slice(0, vissza) : lanc;
  if (marad.length) sz.csereElott.set(kulcs(ujNev), { mennyiseg: sor.mennyiseg, lanc: marad }); else sz.csereElott.delete(kulcs(ujNev));
  sz.nap.koltsegek = sz.nap.koltsegek.map((x, j) => (j === i ? sor : x)).filter((x, j) => j === i || !azonos(kat, ujNev)(x));   // a kiürített régi sora nem maradhat mellette
  return true;
}

/** Akit nem lehet elszámolni: van mennyisége, de nincs ára. Az ilyen új sor nem kerülne fel, ezért szólni kell róla. */
export function arNelkul(sz) {
  const volt = new Set(sz.eredeti.koltsegek.map((r) => JSON.stringify(r)));
  return sz.nap.koltsegek.filter((r) => r.mennyiseg > 0 && !r.egysegar && !r.ertek && !fuvarBont(r) && !volt.has(JSON.stringify(r)))
    .map((r) => r.megnevezes);
}

// ── Brigád
/** Alapóra: 9, pénteken 8. */
export const alapOra = (datum) => { const [e, h, n] = datum.split("-").map(Number); return new Date(e, h - 1, n, 12).getDay() === 5 ? 8 : 9; };
const meje = (me) => (String(me ?? "").toLowerCase() === "nap" ? "nap" : "óra");
export function atszamol(ertek, meMost, me, ora) {
  if (meje(meMost) === meje(me)) return ertek;
  return kerek(meje(me) === "óra" ? ertek * ora : ertek / ora);
}

/** Napban mért-e a nap brigádsora; ugyanaz az egység, mint a beosztás listáján. `b`: a munka árlistája és brigádja. */
export const napban = (nap, r, b) => tagEgyseg(nap, b.mintak, r.kategoria_id, r.megnevezes,
  meje((b.brigad.find((t) => teljes(t) === teljes(r)) ?? b.brigad.find(azonos(r.kategoria_id, r.megnevezes)))?.me)) === "nap";

/** A tag egysége az ÁRÉ: a nap sora, aztán az árlista, végül a törzs (`_ar_egysege`). */
function tagEgyseg(nap, mintak, kat, nev, sajat) {
  for (const e of [nap.koltsegek.find(azonos(kat, nev))?.egyseg, mintak.find(azonos(kat, nev))?.egyseg]) {
    const t = String(e ?? "").trim().toLowerCase();
    if (t === "óra" || t === "nap") return t;
  }
  return meje(sajat);
}

const CSOPORTOK = ["Építésvezető", "Művezető", "Gépkezelő", "Brigád", "Egyéb"];
const teljes = (t) => JSON.stringify([t.egyseg, t.nev ?? "", t.kategoria_id, t.megnevezes]);
const ember = (t) => JSON.stringify([t.egyseg, t.nev ?? ""]);

/**
 * A beosztás listája: [{ egyseg, tagok: [{ egyseg, nev, kategoria_id, megnevezes, me }] }]. A napra rögzített tag úgy
 * marad, ahogy aznap felvették, akkor is, ha a törzsben azóta átnevezték vagy más költségsorra került (`_tortenelmi_beilleszt`).
 */
export function brigadLista(nap, brigad, mintak) {
  const egysegek = new Map(), sajat = new Set(nap.brigad.map(teljes));
  const tagjai = (egyseg) => { if (!egysegek.has(egyseg)) egysegek.set(egyseg, []); return egysegek.get(egyseg); };
  const tag = (r, me) => ({ egyseg: r.egyseg, nev: r.nev, kategoria_id: r.kategoria_id, megnevezes: r.megnevezes, me });
  for (const t of brigad) tagjai(t.egyseg).push(tag(t, meje(t.me)));
  for (const r of nap.brigad) {
    const tagok = tagjai(r.egyseg), koltseg = azonos(r.kategoria_id, r.megnevezes);
    if (tagok.some((t) => teljes(t) === teljes(r))) continue;
    const szabad = tagok.filter((t) => !sajat.has(teljes(t)));
    const atirt = szabad.filter((t) => koltseg(t) && ember(t) !== ember(r));
    // ugyanaz a név más költségsorral, különben az egyetlen azonos költségsorú tag: átnevezték
    const parja = szabad.find((t) => ember(t) === ember(r)) ?? (atirt.length === 1 ? atirt[0] : null);
    const uj = tag(r, parja?.me ?? tagok.find(koltseg)?.me ?? (GEPEK.includes(r.kategoria_id) ? "nap" : "óra"));
    if (parja) tagok[tagok.indexOf(parja)] = uj; else tagok.push(uj);
  }
  const csoportok = new Map(brigad.map((t) => [t.egyseg, t.csoport]));
  const rang = (e) => { const i = CSOPORTOK.indexOf(csoportok.get(e) || "Egyéb"); return i < 0 ? CSOPORTOK.length : i; };
  return [...egysegek].map(([egyseg, tagok]) => ({ egyseg, tagok: tagok
    .map((t) => ({ ...t, me: tagEgyseg(nap, mintak, t.kategoria_id, t.megnevezes, t.me) })).sort((a, b) => nevSorrend(a.nev, b.nev)) }))
    .sort((a, b) => rang(a.egyseg) - rang(b.egyseg) || nevSorrend(a.egyseg, b.egyseg));
}

export const tagOra = (nap, tag) => nap.brigad.find((r) => teljes(r) === teljes(tag))?.ora ?? 0;
/** Az egy költségsorra dolgozó tagok összege, vagy null, ha egy sincs. */
export function brigadOssz(nap, kat, nev) {
  const tagok = nap.brigad.filter((r) => azonos(kat, nev)(r) && r.ora);
  return tagok.length ? kerek(tagok.reduce((a, r) => a + (r.ora || 0), 0)) : null;
}

/** A bérsor új mennyisége; a kézzel hozzáírt rész megmarad (gépi `uj_mennyiseg`). `regi` null: eddig nem a brigádból jött. */
export function ujMennyiseg(menny, regi, uj) {
  if (!menny || regi === null) return uj;
  if (Math.abs(uj - regi) <= TURES) return menny;
  return kerek(uj + Math.max(0, menny - regi));
}

/**
 * Egy tag órája. A bérsort mindig a brigád ELSŐ módosítása előtti állásból számoljuk újra, különben a gépelés köztes
 * értékei (9 → üres → 12) kézi résznek látszanának.
 */
export function brigadIr(sz, tag, ora, mintak) {
  const { kategoria_id: kat, megnevezes: nev } = tag, kulcs = JSON.stringify([kat, nev]);
  const i = elsoSor(sz.nap, kat, nev);
  if (!sz.alap.has(kulcs)) sz.alap.set(kulcs, { menny: sz.nap.koltsegek[i]?.mennyiseg || 0, regi: brigadOssz(sz.nap, kat, nev) });
  const b = sz.nap.brigad.findIndex((r) => teljes(r) === teljes(tag));
  if (b >= 0) sz.nap.brigad[b] = { ...sz.nap.brigad[b], ora };
  else sz.nap.brigad.push({ egyseg: tag.egyseg, nev: tag.nev, kategoria_id: kat, megnevezes: nev, ora });
  const { menny, regi } = sz.alap.get(kulcs), uj = brigadOssz(sz.nap, kat, nev);
  const kell = uj === null && regi === null ? menny : ujMennyiseg(menny, regi, uj ?? 0);
  if (i < 0 && !kell) return;
  sorIr(sz, i, mintak.find(azonos(kat, nev)) ?? { kategoria_id: kat, megnevezes: nev, egysegar: sz.nap.koltsegek[i]?.egysegar ?? 0, egyseg: sz.nap.koltsegek[i]?.egyseg ?? tag.me }, kell);
}

// ── Fuvar: egy fuvar két sor, a kategória a nevükben áll (gépi `nap_kozos.fuvar_nev`)
export function fuvarBont(r) {
  if (r.kategoria_id !== IDEGEN_FUVAR) return null;
  const nev = (r.megnevezes ?? "").trim();
  for (const [utotag, fajta] of [[FUVAR_KM, "km"], [FUVAR_TO, "to"]])
    if (nev.endsWith(utotag) && nev.length > utotag.length) return { kategoria: nev.slice(0, -utotag.length), fajta };
  return null;
}
export function fuvarok(nap) {
  const ki = new Map();
  for (const r of nap.koltsegek) {
    const b = fuvarBont(r);
    if (!b) continue;
    if (!ki.has(b.kategoria)) ki.set(b.kategoria, { kategoria: b.kategoria, km: 0, to: 0, ar: 0 });
    const f = ki.get(b.kategoria);
    f[b.fajta] = r.mennyiseg ?? 0;
    if (b.fajta === "to") f.ar = r.egysegar ?? 0;
  }
  return [...ki.values()];
}
const dij = (dijak, kategoria, km) => (km && Number.isInteger(km) ? dijak.find((d) => d.kategoria === kategoria && d.km === km)?.ar ?? 0 : 0);

function fuvarSor(sz, kategoria, utotag, mennyiseg, egysegar) {
  const megnevezes = kategoria + utotag, i = elsoSor(sz.nap, IDEGEN_FUVAR, megnevezes);
  const volt = sz.eredeti.koltsegek.find(azonos(IDEGEN_FUVAR, megnevezes));
  const r = volt && volt.mennyiseg === mennyiseg && (volt.egysegar ?? 0) === egysegar ? { ...volt }
    : { kategoria_id: IDEGEN_FUVAR, megnevezes, mennyiseg, egysegar, egyseg: null, ertek: mennyiseg * egysegar };
  if (i < 0) sz.nap.koltsegek.push(r); else sz.nap.koltsegek[i] = r;
}
/** `mezo`: "km" vagy "to". Újraárazni csak a km változása szabad; az eredeti km-re visszaírva a nap saját ára jön vissza. */
export function fuvarIr(sz, kategoria, mezo, ertek, dijak) {
  const most = fuvarok(sz.nap).find((f) => f.kategoria === kategoria) ?? { km: 0, to: 0, ar: 0 };
  const volt = fuvarok(sz.eredeti).find((f) => f.kategoria === kategoria);
  const f = { ...most, [mezo]: ertek };
  if (mezo === "km") f.ar = volt && volt.km === ertek ? volt.ar : dij(dijak, kategoria, ertek);
  fuvarSor(sz, kategoria, FUVAR_KM, f.km, 0);
  fuvarSor(sz, kategoria, FUVAR_TO, f.to, f.ar);
}
export function fuvarTorol(sz, kategoria) {
  sz.nap.koltsegek = sz.nap.koltsegek.filter((r) => fuvarBont(r)?.kategoria !== kategoria);
}
export function fuvarKategoria(sz, regi, uj, dijak) {
  const f = fuvarok(sz.nap).find((x) => x.kategoria === regi);
  fuvarTorol(sz, regi);
  fuvarIr(sz, uj, "to", f?.to ?? 0, dijak);
  fuvarIr(sz, uj, "km", f?.km ?? 0, dijak);
}

// ── Előző nap átvétele
/** Csak akkor kínáljuk fel, ha ma még se ember, se gép nincs beírva: így nem ír felül semmit. */
const beirt = (v) => v != null && v !== 0;           // az elírt szám (NaN) is beírás
export const atveheto = (nap) => !nap.brigad.some((r) => beirt(r.ora))
  && !nap.koltsegek.some((r) => ATVETT.includes(r.kategoria_id) && (beirt(r.mennyiseg) || beirt(r.ertek)));
export const atvehetoSorok = (e) => ({ brigad: e.brigad.filter((r) => r.ora), koltsegek: e.koltsegek.filter((r) => ATVETT.includes(r.kategoria_id) && r.mennyiseg) });

/**
 * A brigád, a gépek és az órák átvétele, MAI áron. A teljes munkanap teljes munkanap marad (csütörtöki 9 óra → pénteki 8).
 * Visszaadja azok nevét, akik már nincsenek a munka brigádjában, ezért kimaradtak.
 */
export function elozoAtvesz(sz, elozo, datum, brigad, mintak) {
  const [regiOra, maiOra] = [alapOra(elozo.datum), alapOra(datum)], kimaradt = [];
  const { brigad: tagok, koltsegek } = atvehetoSorok(elozo);
  const mai = (ertek, regiMe, me) => (ertek === (meje(regiMe) === "nap" ? 1 : regiOra) ? (meje(me) === "nap" ? 1 : maiOra) : atszamol(ertek, regiMe, me, maiOra));
  const lista = brigadLista({ tetelek: [], koltsegek: [], brigad: [] }, brigad, mintak).flatMap((e) => e.tagok);
  for (const r of tagok) {
    const tag = lista.find((t) => teljes(t) === teljes(r)) ?? lista.find((t) => ember(t) === ember(r) && !tagOra(sz.nap, t));
    if (!tag) { kimaradt.push(r.nev || r.megnevezes); continue; }
    brigadIr(sz, tag, mai(r.ora, tagEgyseg(elozo, mintak, r.kategoria_id, r.megnevezes, tag.me), tag.me), mintak);
  }
  const voltBrigad = new Map();
  for (const r of koltsegek) {
    const { kategoria_id: kat, megnevezes: nev } = r, kulcs = JSON.stringify([kat, nev]);
    const osszes = voltBrigad.has(kulcs) ? null : brigadOssz(elozo, kat, nev);   // a brigád az első azonos nevű sorba ír
    voltBrigad.set(kulcs, true);
    const kezi = osszes === null ? r.mennyiseg : Math.max(0, kerek(r.mennyiseg - osszes));
    if (!kezi) continue;
    const minta = mintak.find(azonos(kat, nev)) ?? { kategoria_id: kat, megnevezes: nev, egysegar: r.egysegar, egyseg: r.egyseg };
    const me = minta.egyseg || r.egyseg, oras = (e) => ["óra", "nap"].includes(String(e ?? "").trim().toLowerCase());
    const uj = !oras(me) || !oras(r.egyseg || me) ? kezi : osszes === null ? mai(kezi, r.egyseg || me, me) : atszamol(kezi, r.egyseg || me, me, maiOra);
    const i = elsoSor(sz.nap, kat, nev);
    koltsegIr(sz, i, minta, kerek((sz.nap.koltsegek[i]?.mennyiseg || 0) + uj));
  }
  return kimaradt;
}

// ── Állapot
/** Az elírt számú sorok neve. Amíg van ilyen, nem lehet menteni. */
export function hibasSorok(sz, tetelNev) {
  const rossz = (v) => typeof v === "number" && !Number.isFinite(v);
  return [...sz.nap.tetelek.filter((r) => rossz(r.mennyiseg)).map((r) => tetelNev(r.tetel_id)), ...hibasAlv(sz).map(tetelNev),
    ...sz.nap.brigad.filter((r) => rossz(r.ora)).map((r) => r.nev || r.megnevezes),
    ...sz.nap.koltsegek.filter((r) => rossz(r.mennyiseg)).map((r) => r.megnevezes)];
}
export function valtozott(sz, nevek) {
  if (hibasSorok(sz, String).length || sz.cserek.length) return true;
  return napSzoveg(tisztitott(sz.nap, sz.eredeti), nevek) !== napSzoveg(masol(sz.eredeti), nevek);
}
