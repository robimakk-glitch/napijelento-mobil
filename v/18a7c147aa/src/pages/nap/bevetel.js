// src/pages/nap/bevetel.js – Bevétel: kereső és szűrő egy sorban, alatta a tételek szakaszonként
import { el } from "../../shared/components/elemek.js";
import { arFt, ft, szakaszok, szam } from "../../shared/nap/megjelenites.js";
import { halk, hatraSzoveg, kesobbTulSzoveg, savReszek, szazalek } from "../../shared/nap/allas.js";
import { egeszben, reszben } from "../../shared/nap/osszegek.js";
import { tetelIr } from "../../shared/nap/szerkesztes.js";
import { allasa, szurt, szuroIndul } from "../../shared/nap/szuro.js";
import { talal } from "../../shared/nap/szoveg.js";
import { ujKvTetelLap } from "../../shared/components/uj_kv_tetel.js";
import { cegSav, kiCsinalta } from "./ki_csinalta.js";
import { beiroSor, pontok } from "./mezo.js";
import { szuroGomb } from "./szuro.js";

const LEGFELJEBB = 50, NYITVA = 30;                  // találat a keresőben · eddig nem csukjuk szakaszokba

/** Sáv, alatta: mennyi készült el a költségvetésből, és mennyi van hátra. */
function allasSora(c, t) {
  const doboz = el("div.allas"), teljes = t.mennyiseg || 0, egyseg = t.egyseg ?? "";
  const rajzol = () => {
    const a = allasa(c, t);
    doboz.hidden = !a || !t.megnevezes;              // a költségvetésből hiányzó tételnek nincs mihez mérni
    if (doboz.hidden) return;
    const sz = szazalek(a.osszes, teljes), tul = a.allapot === "tul", hatra = hatraSzoveg(a, teljes, egyseg, c.datum), kesobbTul = kesobbTulSzoveg(a, teljes, egyseg, c.datum);
    doboz.className = `allas ${tul || a.jelzes === "kesobb_tul" ? "tul" : a.allapot === "kesz" ? "megvan" : halk(a) ? "halk" : ""}`;
    const csikok = savReszek(a, teljes).map((w, i) => { const x = el(`i.${["elozo", "aznap", "kesobb"][i]}`); x.style.width = `${w}%`; return x; });
    doboz.replaceChildren(el(`div.allas-sav.${a.allapot}`, { "aria-hidden": "true" }, csikok),
      el("div.allas-sor", {}, el("span", {}, `Kész: ${szam(a.osszes, 6)} / ${szam(teljes, 6)} ${egyseg}`.trim() + (sz === null ? "" : ` (${sz}%)`)),
        el("b", {}, tul ? `Túllépve: ${hatra.replace("-", "")}` : /^[\d-]/.test(hatra) ? `Hátra: ${hatra}` : hatra)),
      ...(kesobbTul ? [el("div.jelzes", {}, kesobbTul)] : []));
  };
  rajzol(); c.figyel(doboz, rajzol);
  return doboz;
}

/** A szakasz fejlécén: hány tétele van kész (a túllépett is elkészült). */
function keszDb(c, tetelek) {
  const ki = el("span"), rajzol = () => {
    const db = c.elozmeny instanceof Map ? tetelek.filter((t) => ["kesz", "tul"].includes(allasa(c, t).allapot)).length : 0;
    ki.textContent = db ? `${db} kész / ${tetelek.length}` : `${tetelek.length} tétel`;
  };
  rajzol(); c.figyel(ki, rajzol);
  return ki;
}

function tetelSora(c, t) {
  const sora = () => c.sz.nap.tetelek.find((r) => r.tetel_id === t.id);
  const sor = beiroSor(c, { nev: t.megnevezes, egyseg: t.egyseg ?? "", ertek: () => sora()?.mennyiseg, ir: (v) => tetelIr(c.sz, t, v),
    alatta: () => { const r = sora(), ar = r?.egysegar ?? t.egysegar ?? 0; return pontok(t.tetelszam, `${arFt(ar)}${t.egyseg ? ` / ${t.egyseg}` : ""}`, r?.mennyiseg && ft(ar * r.mennyiseg)); } });
  sor.classList.add("allasos");
  if (c.alvValaszt && reszben(t)) sor.append(kiCsinalta(c, t));
  if (egeszben(t)) sor.append(cegSav(c, t));
  sor.append(allasSora(c, t));
  return sor;
}

const URES = { beirt: "Erre a napra még nincs beírt tétel.", foly: "Nincs folyamatban lévő tétel.", nem: "Nincs olyan tétel, amit ne kezdtetek volna el.", kesz: "Még nincs kész tétel.", tul: "Nincs túllépett tétel.", mind: "Ennek a munkának még nincs költségvetése." };

export function bevetelLap(c) {
  const { olvasott: { koltsegvetes } } = c, lista = el("div"), elok = new Set(koltsegvetes.map((t) => t.id));
  szuroIndul(c, koltsegvetes);
  const nemJott = el("div.figy", { role: "status", hidden: c.elozmeny !== "hiba" }, "Most nem látszik, miből mennyi van hátra: nem jöttek meg a többi nap adatai. Beírni és menteni így is tudsz."
    + (c.alvValaszt && koltsegvetes.some(reszben) ? " Az sem látszik, legutóbb ki csinálta a részben kiadott tételt: azt most te állítsd be." : ""));

  /** Kevés találat nyitva, sok szakaszonként becsukva. A lista gépelés közben nem szűrődik újra, hogy ne tűnjön el a sor a kéz alól. */
  function szurve() {
    if (!["beirt", "mind"].includes(c.szuro) && c.elozmeny === null) return [el("div.ures", { role: "status" }, "Betöltés…")];
    const talalt = szurt(c, koltsegvetes, c.szuro), torolt = talalt.filter((t) => !elok.has(t.id));
    if (!talalt.length) return [el("div.ures", {}, URES[c.szuro]), c.szuro !== "mind" && koltsegvetes.length > 0 && el("button.mas.teljes", { type: "button", onclick: () => valaszt("mind") }, "Teljes költségvetés")].filter(Boolean);
    const nyitva = talalt.length <= NYITVA;
    let resz = null;
    const ki = szakaszok(talalt.filter((t) => elok.has(t.id))).flatMap((s) => {
      const cim = !nyitva && s.resz && s.resz !== resz ? el("h2.resz", {}, s.resz) : null;
      resz = s.resz;
      if (nyitva) return [el("h2", {}, s.cim), el("section.kartya", {}, s.tetelek.map((t) => tetelSora(c, t)))];
      return [cim, c.savval(`${c.szuro}|${s.tetelek[0].id}`, s.cim, c.szuro === "mind" ? keszDb(c, s.tetelek) : `${s.tetelek.length} tétel`, () => s.tetelek.map((t) => tetelSora(c, t)))].filter(Boolean);
    });
    if (torolt.length) ki.push(el("h2", {}, "A költségvetésből törölve"), el("section.kartya", {}, torolt.map((t) => tetelSora(c, t))));
    return ki;
  }
  const rendben = szakaszok(koltsegvetes).flatMap((s) => s.tetelek), keres = () => Boolean(kereso.value.trim());
  function keresve() {
    const jo = rendben.filter((t) => talal(kereso.value.trim(), `${t.tetelszam ?? ""} ${t.megnevezes ?? ""}`));
    return [el("section.kartya", {}, jo.length ? jo.slice(0, LEGFELJEBB).map((t) => tetelSora(c, t)) : el("div.ures", {}, "Nincs ilyen tétel a költségvetésben.")),
      ...(jo.length > LEGFELJEBB ? [el("div.ures", {}, `Még ${jo.length - LEGFELJEBB} találat van. Írj be többet a szűkítéshez.`)] : [])];
  }
  const rajzol = () => { lista.replaceChildren(...(keres() ? keresve() : szurve())); szuro.rajzol(); };
  function valaszt(k) { c.szuro = k; c.szuroVar = false; kereso.value = ""; rajzol(); }
  const kereso = el("input.kereso", { type: "search", "aria-label": "Keresés a teljes költségvetésben", placeholder: "Keresés", value: c.keresett ?? "", oninput: rajzol });
  c.keresett = null;
  const szuro = szuroGomb(c, koltsegvetes, keres, valaszt);
  /** Beírás közben hiányzó tétel: felvétel után egyedül ez látszik, hogy a mai mennyiség rögtön beírható legyen. */
  function ujTetel() {
    if (c.urlap) return;
    const lap = ujKvTetelLap({ koltsegvetes, felvesz: c.tetelFelvesz, elhagyva: c.elhagyva, zar: () => { c.urlap = false; },
      kesz(t, uzenet) { if (!c.gyoker.isConnected) return; c.tetelFelveve(t); c.keresett = t.megnevezes; c.uzenet = `${uzenet} A mai mennyiséget lent írhatod be.`; c.bevetelre(); } });
    c.urlap = true; c.gyoker.append(lap); lap.showModal();
  }
  let toltott = c.elozmeny === null;                 // a többi nap adata később jön: az állapotok csak akkor derülnek ki
  c.figyel(nemJott, () => {
    if (!toltott || c.elozmeny === null) return;
    toltott = false; nemJott.hidden = c.elozmeny !== "hiba";
    szuroIndul(c, koltsegvetes);
    if (!keres() && c.szuro !== "beirt" && !lista.contains(document.activeElement)) rajzol(); else szuro.rajzol();
  });
  rajzol();
  return [nemJott, el("div.keresosor", {}, kereso, szuro.gomb, el("button.uj-kv", { type: "button", "aria-haspopup": "dialog", "aria-label": "Új tétel a költségvetésbe", onclick: ujTetel }, "+ Új tétel")), lista];
}
