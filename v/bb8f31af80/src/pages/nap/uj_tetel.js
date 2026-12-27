// src/pages/nap/uj_tetel.js – „+ Új tétel”: felvétel a munka árlistájába, és ha van, rögtön a mai mennyiség
import { el } from "../../shared/components/elemek.js";
import { arFt, KATEGORIAK, szam } from "../../shared/nap/megjelenites.js";
import { azonosMinta, ellenoriz, hasonlok, MAR_BEIRVA, ugyanaz } from "../../shared/nap/uj_tetel.js";
import { elsoSor, koltsegIr } from "../../shared/nap/szerkesztes.js";
import { pontok } from "./mezo.js";

const ALAP_CSOPORT = 10;                             // Egyéb építőanyag
const arSzoveg = (m) => (m.egysegar ? `${arFt(m.egysegar)}${m.egyseg ? ` / ${m.egyseg}` : ""}` : "nincs ára");

export function ujTetelLap(c) {
  const { b, sz } = c;
  let fut = false;
  const mezo = (cimke, tul) => { const m = el("input", { type: "text", autocomplete: "off", ...tul }); return [m, el("label.urlap-mezo", {}, cimke, m)]; };
  const csoport = el("select", {}, KATEGORIAK.map((nev, k) => el("option", { value: k, selected: k === ALAP_CSOPORT }, nev)));
  const szamos = { inputmode: "decimal" };
  const [nev, nevCimke] = mezo("Megnevezés", { maxlength: 200, enterkeyhint: "next" }), [egyseg, egysegCimke] = mezo("Egység", { maxlength: 20, autocapitalize: "off" });
  const [ar, arCimke] = mezo("Egységár (Ft)", szamos), [menny, mennyCimke] = mezo("Mai mennyiség", szamos), mezok = { nev, ar, menny };
  const hasonlo = el("div.figy", { role: "status", hidden: true }), hiba = el("div.figy.hiba", { role: "alert", hidden: true });
  const kat = () => Number(csoport.value);

  function hasonloRajz() {
    const lista = hasonlok(b.mintak, kat(), nev.value);
    hasonlo.hidden = !lista.length;
    hasonlo.replaceChildren(...(lista.length ? ["Hasonló már van:", ...lista.map((m) => el("div", {}, el("b", {}, m.megnevezes), ` · ${pontok(arSzoveg(m), m.kategoria_id !== kat() && KATEGORIAK[m.kategoria_id])}`))] : []));
  }
  function szol(szoveg, melyik = null) {
    for (const [k, m] of Object.entries(mezok)) { m.classList.toggle("hibas", k === melyik); m.setAttribute("aria-invalid", String(k === melyik)); }
    hiba.hidden = !szoveg; hiba.textContent = szoveg;
    if (melyik) mezok[melyik].focus(); else if (szoveg) hiba.scrollIntoView({ block: "nearest" });
  }
  function varakozik(be) {
    fut = be; urlap.inert = be; megse.disabled = felvesz.disabled = be;
    felvesz.textContent = be ? "Felvétel folyamatban…" : "Felveszem";
  }

  async function mehet() {
    if (fut) return;
    const e = ellenoriz(sz.nap, { kat: kat(), nev: nev.value, egyseg: egyseg.value, ar: ar.value, menny: menny.value });
    if (e.hiba) return szol(e.hiba, e.mezo);
    szol("");
    let minta = azonosMinta(b.mintak, e.sor.kategoria_id, e.sor.megnevezes);
    if (!minta) {
      varakozik(true);
      try { minta = await c.mintaFelvesz(e.sor); } catch (h) {
        console.error(h);
        return szol(`${h.kod ? h.message : "Váratlan hiba történt."} A tétel lehet, hogy nem került fel; amit beírtál, itt megmaradt. Nyomd meg újra a Felveszem gombot.`);
      } finally { varakozik(false); }
      if (!c.gyoker.isConnected) return;             // közben elhagyták a napot
      b.mintak.push(minta);
      if (!lap.isConnected) {                        // a telefon „Vissza” gombja küldés közben is bezárhatja
        minta.friss = true; c.uzenet = `Az árlistára felkerült: ${minta.megnevezes}. A mai mennyiséget nem írtam be.`;
        return c.rajzol();
      }
    }
    if (!ugyanaz(minta, e.sor)) {                    // másé vagy a gépé: az ő ára él, de ne szó nélkül
      ar.value = minta.egysegar ? szam(minta.egysegar) : ""; egyseg.value = minta.egyseg ?? "";
      return szol(`Ez a tétel már rajta van az árlistán (${arSzoveg(minta)}). Beírtam az ottani árat és egységet; ha így jó, nyomd meg újra. Az árlista árát a gépen lehet átírni.`);
    }
    // Az árlistán a név szóközei eltérhetnek a beírttól: a napot a talált sor nevével is meg kell nézni, mielőtt írunk.
    const napi = () => sz.nap.koltsegek[elsoSor(sz.nap, minta.kategoria_id, minta.megnevezes)];
    if (e.mennyiseg && napi()?.mennyiseg) return szol(MAR_BEIRVA, "menny");
    minta.friss = true;                              // mennyiség nélkül is látsszon a csoportjában, amíg a nap nyitva van
    if (e.mennyiseg) koltsegIr(sz, elsoSor(sz.nap, minta.kategoria_id, minta.megnevezes), minta, e.mennyiseg);
    const napiAr = e.mennyiseg ? napi().egysegar : null, regiAr = napiAr && napiAr !== minta.egysegar ? ` Ezen a napon a korábban rögzített ára él: ${arFt(napiAr)}.` : "";
    c.uzenet = `Az árlistán van: ${minta.megnevezes}, ${KATEGORIAK[minta.kategoria_id]}. `
      + (e.mennyiseg ? "A mai mennyiséget is beírtam; a nap mentésével kerül fel." + regiAr : minta.egysegar ? "Mennyiséget még nem írtál be." : "Nincs ára, ezért mennyiség még nem írható be hozzá. Az árát a gépen, az Árak lapon lehet megadni.");
    c.kinyit(`k${minta.kategoria_id}`);
    c.valtozas();
    lap.close();
  }

  const megse = el("button.mas", { type: "button", onclick: () => lap.close() }, "Mégse"), felvesz = el("button.fo", { type: "submit" }, "Felveszem");
  const urlap = el("div.lapka-test", {}, el("label.urlap-mezo", {}, "Csoport", csoport), nevCimke, el("div.urlap-harom", {}, egysegCimke, arCimke, mennyCimke), hasonlo, hiba,
    el("div.urlap-tipp", {}, "Ennek a munkának az árlistájába kerül, a gépen is megjelenik. A sablon nem változik."));
  const lap = el("dialog.lapka", { "aria-label": "Új tétel az árlistába" }, el("h2", {}, "Új tétel az árlistába"),
    el("form", { novalidate: true, onsubmit: (ev) => { ev.preventDefault(); mehet(); } }, urlap, el("div.urlap-gombok", {}, megse, felvesz)));
  nev.addEventListener("input", hasonloRajz); csoport.addEventListener("change", hasonloRajz);
  lap.addEventListener("cancel", (ev) => { if (fut) ev.preventDefault(); });
  c.urlap = true;                                    // nyitott lap alatt az app ne frissüljön magától
  lap.addEventListener("close", () => { c.urlap = false; lap.remove(); c.rajzol(); });
  return lap;
}
