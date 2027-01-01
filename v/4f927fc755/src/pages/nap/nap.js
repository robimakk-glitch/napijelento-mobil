// src/pages/nap/nap.js
// A NAP: Kiadás · Bevétel · Összegzés, beírás és Mentés. Itt a keret, a piszkozat és a mentés van; a lapok külön fájlban.
import { munkaFejlec } from "../../shared/components/fejlec.js";
import { el, sav } from "../../shared/components/elemek.js";
import { vonalJel } from "../../shared/components/jel.js";
import { monogramKor } from "../../shared/components/monogram.js";
import { alvValtozas, beirtTetelek } from "../../shared/nap/ki_csinalta.js";
import { datumCim, eltol, ft, jo } from "../../shared/nap/megjelenites.js";
import { napOsszegek } from "../../shared/nap/osszegek.js";
import { arNelkul, hibasSorok, valtozott } from "../../shared/nap/szerkesztes.js";
import { visszatolt } from "../../shared/nap/visszatolt.js";
import { beirasOlvas, cserekIr, elozmenyOlvas, mintaFelvesz, napMent } from "../../shared/services/nap_beiras.js";
import { tetelFelvesz } from "../../shared/services/koltsegvetes.js";
import { SzerverHiba } from "../../shared/services/kapcsolat.js";
import { kikOlvas } from "../../shared/services/ki.js";
import { napOlvas, napSzuro } from "../../shared/services/nap_szerver.js";
import { bevetelLap } from "./bevetel.js";
import { kiadasLap } from "./kiadas.js";
import { osszegzesLap } from "./osszegzes.js";

const FULEK = ["Kiadás", "Bevétel", "Összegzés"], LAPOK = [kiadasLap, bevetelLap, osszegzesLap];
const NEM_MENT = {
  valtozatlan: "Nincs mit menteni, a nap nem változott.",
  ures: "Üres napot innen nem lehet menteni, mert a gépek törlésnek vennék. A teljes nap törlése a gépi programban van.",
  hianyos_tetel: "A nap egyik tételét nem találom a költségvetésben, ezért nem mentettem. Ezt a napot a gépi programban javítsd.",
  torolt_tetel: "Az egyik beírt tételt közben törölték a költségvetésből. Vedd ki a mennyiségét, és mentsd újra.",
  hibas_szam: "Van elírt szám a napon. Javítsd ki, és mentsd újra.",
  alv_megjott: "Most jött meg, legutóbb ki csinálta a részben kiadott tételt, és ettől változott a kiadás. Nézd át, és mentsd újra.",
  azonos_tetel: "Két beírt tételnek azonos a száma, a neve és az ára, a gépi program nem tudná szétválasztani őket. Írd a teljes mennyiséget az egyikhez.",
};
const nyitva = new Set();                            // a kinyitott sávok napváltás után is nyitva maradnak
let ful = 0, nyitottMunka = null;

export async function napLap({ kapcsolat, piszkozat, ervenyes, kiNev, munka, datum, ma, munkakhoz, napra, honapra, ujra, lejart, foglalt, elhagyva = () => {}, alvValaszt = false }) {
  const ki = kapcsolat.ki(), iro = crypto.randomUUID();
  const multbol = elozmenyOlvas(kapcsolat, munka, datum).catch((hiba) => { console.error(hiba); return "hiba"; });   // nem várunk rá: a beírás előbb nyíljon meg
  const [friss, b, kik] = await Promise.all([napOlvas(kapcsolat, munka, datum), beirasOlvas(kapcsolat, munka, datum), kikOlvas(kapcsolat, napSzuro(munka, datum))]);
  if (!ervenyes()) return null;                      // közben elhagyott lap ne vegye át a piszkozatot a láthatótól
  if (nyitottMunka !== munka) { nyitva.clear(); ful = 0; nyitottMunka = munka; }
  const { olvasott, sz, fuggok, utkozes } = visszatolt(friss, piszkozat.olvas(ki, munka, datum), datum, alvValaszt);
  let figyelok = [], ment = false, tarHiba = false, mase = false, gazda = false, kesz = false;

  const c = {
    olvasott, b, sz, datum, ma, alvValaszt, o: null, piszkos: false, uzenet: "", gyoker: null,
    szuro: null,                                                       // a Bevétel lap szűrője; minden megnyitáskor a naphoz illővel indul
    elozmeny: null,                                  // a többi nap mennyiségei; null: még tölt, "hiba": nem jött meg
    tetel: (id) => olvasott.tetelek.find((t) => t.id === id) ?? { id },
    savval: (kulcs, cim, ertek, tartalom) => sav(cim, ertek, tartalom, nyitva.has(kulcs), (nyit) => (nyit ? nyitva.add(kulcs) : nyitva.delete(kulcs))),
    kinyit: (kulcs) => nyitva.add(kulcs),
    mintaFelvesz: (sor) => mintaFelvesz(kapcsolat, munka, sor),
    tetelFelvesz: (id, adat) => tetelFelvesz(kapcsolat, munka, id, adat),
    /** A költségvetésbe most felvett tétel a nyitott napon is választható legyen. */
    tetelFelveve(t) {
      if (olvasott.tetelek.some((x) => x.id === t.id)) return;
      olvasott.tetelek.push(t); olvasott.koltsegvetes.push(t); olvasott.nevek.set(t.id, [t.tetelszam, t.megnevezes]);
    },
    elhagyva,
    bevetelre: () => valt(1),
    keresett: null,                                  // a Bevétel lap keresője ezzel nyílik, egyszer
    urlap: false,                                    // nyitott, még fel nem vett új tétel
    /** `fv` minden változáskor lefut, amíg `elem` a lapon van. */
    figyel: (elem, fv) => figyelok.push([elem, fv]),
    valtozas() {
      szamol(); megorzes();
      const regi = figyelok; figyelok = [];          // a közben újraépülő sorok ide jelentkeznek be, ne vesszenek el
      figyelok = [...regi.filter(([e, fv]) => e.isConnected && (fv(), true)), ...figyelok];
      felso();
    },
    rajzol: () => valt(ful, false),
    elvet() { if (confirm("Elveted a nem mentett beírást? Nem lehet visszahozni.")) { piszkozat.torol(ki, munka, datum, iro); kesz = true; ujra(); } },
  };
  /** A cégek része a napon, ahogy fel kell menjen. Kikapcsolt választásnál üres: marad, ami a szerveren áll, annak híján a kiadott rész aránya számít. */
  const alvMost = () => (alvValaszt ? alvValtozas(c, olvasott.tetelek, fuggok.flatMap((p) => Object.keys(p.p_alv ?? {}))) : {});
  const szamol = () => {
    c.o = napOsszegek({ nap: sz.nap, osszesTetel: alvValaszt ? beirtTetelek(c, olvasott.tetelek) : olvasott.tetelek, rezsi: olvasott.munka.rezsi_szazalek, datum });
    c.piszkos = fuggok.length > 0 || valtozott(sz, olvasott.nevek) || arNelkul(sz).length > 0 || Object.keys(alvMost()).length > 0;
  };
  /** Minden változás azonnal a telefonra kerül: bezárt oldal, lejárt belépés vagy hívás ne vigye el. */
  function megorzes() {
    if (kesz || kapcsolat.idegen()) return;          // más lépett be vagy kiléptek: az adat itt nem maradhat
    const atvesz = !gazda;                           // az első sikeres írásig ez a frissen megnyitott lap veszi át a napot
    mase = !atvesz && piszkozat.mase(ki, munka, datum, iro);
    tarHiba = c.piszkos && !piszkozat.ment(ki, munka, datum, iro, { fejlec: olvasott.fejlec, eredeti: sz.eredeti, nap: sz.nap, alap: [...sz.alap], alv: [...sz.alv], alvLatott: olvasott.alvLatott, cserek: sz.cserek, csereElott: [...sz.csereElott], fuggok }, atvesz);
    if (!c.piszkos) piszkozat.torol(ki, munka, datum, iro, atvesz);
    gazda ||= !tarHiba;
    savok.replaceChildren(...[
      mase && el("div.figy", { role: "alert" }, "Ezt a napot egy másik lapon írod tovább, innen már nem menthető.", el("button.mas", { type: "button", onclick: ujra }, "Itt folytatom")),
      tarHiba && el("div.figy", { role: "alert" }, "A telefon tárhelye tele van, a beírást nem tudom félretenni. Mentsd, mielőtt továbblépsz vagy bezárod az oldalt.")].filter(Boolean));
  }

  const elhagy = (hova) => (...a) => { if (!(tarHiba && !kesz) || confirm("A beírást nem tudtam félretenni. Ha továbblépsz, elvész. Továbblépsz?")) hova(...a); };
  const masNap = elhagy(napra), masMunka = elhagy(munkakhoz), havi = elhagy(honapra), megmaradt = () => (tarHiba ? "A beírásod csak ezen az oldalon van meg, ne zárd be." : "A beírásod megmaradt.");
  const test = el("main.tartalom"), lab = el("div.lab"), osszegek = FULEK.map(() => el("b"));
  const gombok = FULEK.map((nev, i) => el("button", { type: "button", onclick: () => lapra(i) }, nev, osszegek[i]));
  const mentGomb = el("button.fo", { type: "button", onclick: () => mentes() }, "Mentés");
  function felso() {
    [c.o.kiadas, c.o.bevetel, c.o.eredmeny].forEach((v, i) => { osszegek[i].textContent = ft(v); });
    osszegek[2].className = c.o.bevetel || c.o.kiadas ? (c.o.eredmeny < 0 ? "veszteseg" : "nyereseg") : "";
    mentGomb.disabled = !c.piszkos || ment || mase || Boolean(utkozes);
  }
  function valt(i, tetejere = true) {
    const y = test.scrollTop;
    ful = i; figyelok = [];
    gombok.forEach((g, k) => { g.classList.toggle("be", k === i); if (k === i) g.setAttribute("aria-current", "page"); else g.removeAttribute("aria-current"); });
    const mas = piszkozat.lista(ki).filter((p) => p.munka === munka && p.datum !== datum);
    test.replaceChildren(...[
      utkozes && el("div.figy", { role: "alert" }, `Ezt a napot közben más módosította${utkozes.modositotta_nev ? ` (${utkozes.modositotta_nev})` : ""}, ezért a beírásod nem menthető rá. Itt még megnézheted; ha kiírtad magadnak, töltsd be a friss napot.`,
        el("button.mas", { type: "button", onclick: c.elvet }, "Friss nap betöltése")),
      c.uzenet && el("div.figy", { role: "status" }, c.uzenet),
      ...mas.map((p) => el("div.figy", {}, "Van egy nem mentett napod: ", el("button.link", { type: "button", onclick: () => masNap(p.datum) }, datumCim(p.datum, ma)))),
      ...LAPOK[i](c)].filter(Boolean));
    lab.replaceChildren(...[i > 0 && el("button.mas", { type: "button", onclick: () => lapra(i - 1) }, "Vissza"),
      i < 2 ? el("button.fo", { type: "button", onclick: () => lapra(i + 1) }, `Tovább: ${FULEK[i + 1]}`) : mentGomb].filter(Boolean));
    felso();
    test.scrollTop = tetejere ? 0 : y;
  }

  const lapra = (i) => { c.uzenet = ""; valt(i); };

  async function mentes() {
    if (ment) return;
    const uzen = (szoveg) => { c.uzenet = szoveg; valt(2); };
    if (hibasSorok(sz, String).length) return uzen("");      // a lap kiírja, melyik sor az
    ment = true; c.uzenet = ""; keret.inert = true; mentGomb.disabled = true; mentGomb.textContent = "Mentés folyamatban…";
    let eredmeny;
    try {
      eredmeny = await kapcsolat.kozben(async () => {
        const latott = c.o.kiadas;
        if (alvValaszt && c.elozmeny === null) await multbol;      // új napon a legutóbbi választás a többi napból jön
        if (c.o.kiadas !== latott) return { allapot: "nem_ment", ok_kod: "alv_megjott" };
        const e = await napMent(kapcsolat, { munka, datum, olvasott, uj: sz.nap, alv: alvMost(), kiNev }, fuggok, () => {
          megorzes();                                // otthagyott lap ne küldjön, ha a napot már egy újabb lap írja: az ütközne vele
          if (mase) throw new SzerverHiba("szerver", "Ezt a napot egy másik lapon írod tovább.");
        });
        // A cserék csak a nap UTÁN mennek: félbeszakadva a piszkozat még őrzi őket. Ha csak csere volt, a napon nincs mit menteni.
        const csakCsere = e.ok_kod === "valtozatlan" && !fuggok.length && !arNelkul(sz).length;
        if (csakCsere) { megorzes(); if (mase) throw new SzerverHiba("szerver", "Ezt a napot egy másik lapon írod tovább."); }
        return sz.cserek.length && (e.allapot === "mentve" || csakCsere) ? { allapot: "mentve", csakCsere, csere: await cserel() } : e;
      });
    } catch (hiba) {
      eredmeny = { hiba };
    } finally {
      ment = false; keret.inert = false; mentGomb.textContent = "Mentés";
    }
    if (eredmeny.allapot === "mentve") { kesz = true; if (!eredmeny.csere?.ujra) piszkozat.torol(ki, munka, datum, iro); return elmentve(eredmeny); }
    szamol(); megorzes();
    if (eredmeny.hiba) {
      console.error(eredmeny.hiba);
      if (eredmeny.hiba.kod === "lejart" && tarHiba) return uzen("Lejárt a bejelentkezésed, ezért nem ment el. A beírásod csak ezen az oldalon van meg: írd ki magadnak, aztán lépj tovább, és újra beléphetsz.");
      if (eredmeny.hiba.kod === "lejart") return lejart(`${eredmeny.hiba.message} ${megmaradt()}`);
      return uzen(`${eredmeny.hiba.kod ? eredmeny.hiba.message : "Váratlan hiba történt."} ${megmaradt()} Mentsd újra.`);
    }
    if (eredmeny.allapot === "utkozes" && tarHiba) return uzen("Ezt a napot közben más módosította, ezért nem írtam felül. A beírásod csak ezen az oldalon van meg: írd ki magadnak, mielőtt továbblépsz.");
    if (eredmeny.allapot === "utkozes") return ujra();       // a piszkozat megvan: az újraolvasott lap mutatja az ütközést
    if (eredmeny.ok_kod === "valtozatlan" && fuggok.length) return uzen("A nap most nem változott, de egy korábbi mentésedre nem jött válasz. Ha a napot így jónak látod, vesd el a beírást lent.");
    uzen(NEM_MENT[eredmeny.ok_kod] ?? "Nem sikerült menteni.");
  }
  /** A cserék az árlistára. A nap ekkor már fent van, ezért hibánál nem dob, hanem visszaadja a kiírandó mondatot és azt, hogy érdemes-e ismételni. */
  async function cserel() {
    try {
      const kimaradt = await cserekIr(kapcsolat, munka, sz.cserek);
      return kimaradt.length ? { szoveg: `A csere csak erre a napra érvényes, mert közben lekerült az árlistáról: ${kimaradt.join(", ")}.` } : null;
    } catch (hiba) {
      console.error(hiba);
      return { ujra: true, szoveg: `${hiba.kod ? hiba.message : "Váratlan hiba történt."} A csere a következő napokra még nem ment át. Ha most továbblépsz, később ezt a napot megnyitva és elmentve pótolhatod.` };
    }
  }
  /** A csere hibája a mentés utáni lapon, újrapróbálással. */
  function csereDoboz(gond) {
    const doboz = el("div.figy", { role: "alert" });
    const mutat = (g) => {
      if (!g) return doboz.replaceChildren("A csere a következő napokra is átment.");
      doboz.replaceChildren(...[g.szoveg, g.ujra && el("button.mas", { type: "button", onclick: async (ev) => {
        if (ment) return;
        ment = true; ev.target.disabled = true; ev.target.textContent = "Folyamatban…";
        const v = await kapcsolat.kozben(cserel);
        ment = false; if (!v?.ujra) piszkozat.torol(ki, munka, datum, iro);
        mutat(v);
      } }, "Csere újra")].filter(Boolean));
    };
    mutat(gond);
    return doboz;
  }
  function elmentve({ csakCsere = false, csere = null } = {}) {
    const artalan = arNelkul(sz);
    const cim = el("h2", { tabindex: "-1" }, csakCsere ? (csere ? "A nap nem változott" : "A csere elmentve") : "A nap elmentve");
    test.replaceChildren(el("div.elmentve", { role: "status" }, el("div.pipa", { "aria-hidden": "true" }, "✓"), cim, el("div", {}, `${datumCim(datum, ma)}: ${ft(c.o.eredmeny)} eredmény`),
      el("div", {}, "A gépi programban a következő szinkronnál jelenik meg."),
      csere && csereDoboz(csere),
      artalan.length > 0 && el("div.figy", {}, `Nincs ára, ezért nem került fel: ${artalan.join(", ")}.`)));
    lab.replaceChildren(el("button.mas", { type: "button", onclick: munkakhoz }, "Munkák"), el("button.fo", { type: "button", onclick: honapra }, "Havi nézet"));
    nav.hidden = true; savok.replaceChildren(); test.scrollTop = 0; ful = 0;
    cim.focus();
  }

  const naptar = el("input", { type: "date", value: datum, "aria-label": "Másik nap választása", onchange: () => { if (jo(naptar.value) && naptar.value !== datum) masNap(naptar.value); } });
  const lepo = (jel, nev, nap_) => el("button.lepo", { type: "button", "aria-label": nev, onclick: () => masNap(eltol(datum, nap_)) }, jel);
  const savok = el("div.savok"), beirok = (!friss.fejlec?.torolve && kik.get(datum)) || [];
  const nav = el("nav", { "aria-label": "A nap lapjai" }, gombok);
  const keret = c.gyoker = el("div.lap-nap", {},
    munkaFejlec(olvasott.munka.megnevezes, masMunka),
    el("div.datumsor", {}, lepo("‹", "Előző nap", -1), el("label.datum", { onclick: () => { try { naptar.showPicker(); } catch { /* a rendszer magától nyitja */ } } }, el("span", {}, datumCim(datum, ma)), naptar), lepo("›", "Következő nap", 1),
      el("button.honap", { type: "button", onclick: () => havi() }, vonalJel(16, "M1.5 4.5h13v10h-13zM1.5 7.5h13M5 1.5v4M11 1.5v4"), "Hónap")),
    beirok.length > 0 && el("div.beirta", {}, "Beírta:", beirok.map((n) => el("span", {}, monogramKor(n, true), n))),
    nav, savok, test, lab);
  szamol(); megorzes();
  valt(utkozes ? 2 : ful);
  // Itt nem szűrünk `isConnected`-re, mint a `valtozas`: a lap ilyenkor lehet, hogy még nincs a dokumentumban.
  multbol.then((m) => { c.elozmeny = m; szamol(); felso(); figyelok.forEach(([, fv]) => fv()); });
  foglalt(() => ment || (!kesz && (c.piszkos || c.urlap)));       // beírás közben ne frissüljön magától a lap
  return keret;
}
