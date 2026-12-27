// src/pages/munkak/lezartak.js – A lezárt munkák: gyűjtőmunkánként egy lenyitható kártya, benne idővonal, a legutóbb lezárt van felül
// Az egyedüli munkák egy közös, utolsó kártyán vannak. Visszanyitni a munka havi lapjának alján lehet (pages/honap/lezaras.js).
import { el, toltes } from "../../shared/components/elemek.js";
import { datumReszek, idoszak, szam } from "../../shared/nap/megjelenites.js";
import { lezartCsoportok } from "../../shared/nap/munka_lista.js";

function sor({ munka, nap, becsult, szamok }, egyedi, nyit, osszeg) {
  const [honapNap, ev] = nap ? datumReszek(nap) : ["—", ""], v = szamok?.eredmeny ?? null;
  return el(`button.zart${becsult ? ".becsult" : ""}`, { type: "button", onclick: () => nyit(munka.id) },
    el("span.mikor", {}, el("b", {}, honapNap), el("small", {}, ev)), el("span.pont", becsult ? { role: "img", "aria-label": "utolsó beírt nap" } : { "aria-hidden": "true" }),
    el("span.kozep", {}, el("b", {}, munka.megnevezes || "(névtelen)"), egyedi && el("small", {}, munka.koltseghely?.trim() || "költséghely nélkül"), szamok?.tol && el("small", {}, idoszak(szamok.tol, szamok.ig))),
    el(`b.osszeg${v === null || Math.round(v) === 0 ? "" : v < 0 ? ".rossz" : ".jo"}`, {}, osszeg(v)));
}

/** `szamok`: Map a munkák számaival; undefined, amíg úton vannak; null, ha nem jöttek meg. `nyitva`: a lenyitott kártyák kulcsai, a számok érkezése után is megmaradnak. */
export function lezartKartyak(lezart, szamok, { nyit, nyitva, ma }) {
  // Lezárási idő nélkül a sorrend is a számokkal jön: a már kinyitott lista ne rendeződjön át az ujj alatt.
  if (szamok === undefined && lezart.some((m) => !m.lezarva)) return [toltes()];
  const osszeg = (v) => (v !== null ? szam(v, 0) : szamok === undefined ? "…" : "—"), cs = lezartCsoportok(lezart, szamok);
  const utolso = (nap) => { const [d, ev] = datumReszek(nap); return ` · utolsó: ${ev === ma.slice(0, 4) ? "" : `${ev}. `}${d}`; };
  return [cs.some((c) => c.sorok.some((s) => s.becsult)) && el("p.jelmagyarazat", {}, el("span.pont", { "aria-hidden": "true" }), "a dátum az utolsó beírt nap"),
    ...cs.map(({ kulcs, sorok, eredmeny }) => {
      const vonal = el("div.idovonal", { hidden: !nyitva.has(kulcs) }, sorok.map((s) => sor(s, kulcs === null, nyit, osszeg)));
      const fej = el("button.zartcim", { type: "button", "aria-expanded": String(!vonal.hidden), onclick() {
        vonal.hidden = !vonal.hidden;
        if (vonal.hidden) nyitva.delete(kulcs); else nyitva.add(kulcs);
        fej.setAttribute("aria-expanded", String(!vonal.hidden));
      } }, el("span.nyil", { "aria-hidden": "true" }, "›"), el("span.kozep", {}, el("b", {}, kulcs ?? "Egyedi munkák"), el("small", {}, `${sorok.length} munka${sorok[0].nap ? utolso(sorok[0].nap) : ""}`)),
        el("span.jobb", {}, el("b", {}, osszeg(eredmeny)), el("small", {}, "eredmény, Ft")));
      return el("section.kartya", {}, fej, vonal);
    })].filter(Boolean);
}
