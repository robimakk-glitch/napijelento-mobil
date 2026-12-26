// src/pages/munkak/munkak.js – Munkák listája, és a jóváhagyásra váró fiók üzenete
import { el } from "../../shared/components/elemek.js";
import { datumCim } from "../../shared/nap/megjelenites.js";

const fejlec = (nev, kilep) => el("header.fejlec", {}, el("div", {}, el("h1", {}, "Munkák"), nev && el("div.ki", {}, nev)),
  el("button.kilep", { type: "button", onclick: kilep }, "Kilépés"));

export function munkakLap({ munkak, nev, utolso, felbe = [], ma, nyit, napra, kilep }) {
  const nevek = new Map(munkak.map((m) => [m.id, m.megnevezes || "(névtelen)"]));
  return el("div.lap-munkak", {}, fejlec(nev, kilep), el("main.tartalom", {},
    felbe.filter((p) => nevek.has(p.munka)).map((p) => el("button.munka.felbe", { type: "button", onclick: () => napra(p) },
      el("b", {}, `Nem mentett nap: ${datumCim(p.datum, ma)}`), el("span", {}, nevek.get(p.munka)))),
    munkak.length ? munkak.map((m) => el("button.munka", { type: "button", onclick: () => nyit(m.id) },
      el("b", {}, m.megnevezes || "(névtelen)"),
      el("span", {}, [m.koltseghely, m.id === utolso && munkak.length > 1 && "legutóbb megnyitva"].filter(Boolean).join(" · "))))
      : el("div.allapot", {}, "Nincs hozzád rendelt futó munka. Az építésvezető vagy a rendszergazda tud hozzáadni.")));
}

export function varoLap({ ujra, kilep }) {
  return el("div.lap-munkak", {}, fejlec("", kilep), el("main.tartalom", {}, el("div.allapot", {},
    el("b", {}, "A fiókod jóváhagyásra vár"), "A rendszergazda engedélyezése után látod a munkáidat.",
    el("button.fo", { type: "button", onclick: ujra }, "Megnézem újra"))));
}
