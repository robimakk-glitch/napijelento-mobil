// src/pages/munkak/lezartak.js – A lezárt munkák idővonala: gyűjtőmunkánként egy kártya, benne a legutóbb lezárt van felül
// Visszanyitni a megnyitott munka havi lapjának alján lehet (pages/honap/lezaras.js).
import { el, toltes } from "../../shared/components/elemek.js";
import { datumReszek, idoszak, szam } from "../../shared/nap/megjelenites.js";
import { lezartCsoportok } from "../../shared/nap/munka_lista.js";


function sor({ munka, nap, becsult, szamok }, nyit, osszeg) {
  const [honapNap, ev] = nap ? datumReszek(nap) : ["—", ""], v = szamok?.eredmeny ?? null;
  return el(`button.zart${becsult ? ".becsult" : ""}`, { type: "button", onclick: () => nyit(munka.id) },
    el("span.mikor", {}, el("b", {}, honapNap), el("small", {}, ev)), el("span.pont", { "aria-hidden": "true" }),
    el("span.kozep", {}, el("b", {}, munka.megnevezes || "(névtelen)"), becsult && el("small", {}, "utolsó beírt nap"), szamok?.tol && el("small", {}, idoszak(szamok.tol, szamok.ig))),
    el(`b.osszeg${v === null || Math.round(v) === 0 ? "" : v < 0 ? ".rossz" : ".jo"}`, {}, osszeg(v)));
}

/** `szamok`: Map a munkák számaival; undefined, amíg úton vannak; null, ha nem jöttek meg. */
export function lezartKartyak(lezart, szamok, nyit) {
  // Lezárási idő nélkül a sorrend is a számokkal jön: a már kinyitott lista ne rendeződjön át az ujj alatt.
  if (szamok === undefined && lezart.some((m) => !m.lezarva)) return [toltes()];
  const osszeg = (v) => (v !== null ? szam(v, 0) : szamok === undefined ? "…" : "—");
  return lezartCsoportok(lezart, szamok).map(({ kulcs, sorok, eredmeny }) => el("section.kartya", {},
    el("div.zartcim", {}, el("span.kozep", {}, el("b", {}, kulcs || "Költséghely nélkül"), el("small", {}, `${sorok.length} munka`)),
      el("span.jobb", {}, el("b", {}, osszeg(eredmeny)), el("small", {}, "eredmény, Ft"))),
    el("div.idovonal", {}, sorok.map((s) => sor(s, nyit, osszeg)))));
}
