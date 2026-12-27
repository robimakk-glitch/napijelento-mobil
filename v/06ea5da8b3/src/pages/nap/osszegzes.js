// src/pages/nap/osszegzes.js – Összegzés: eredmény, figyelmeztetések és a beírt sorok mentés előtt
import { el } from "../../shared/components/elemek.js";
import { ft, KATEGORIAK, szam } from "../../shared/nap/megjelenites.js";
import { arNelkul, fuvarok, hibasSorok } from "../../shared/nap/szerkesztes.js";
import { nincs } from "./mezo.js";

const figy = (szoveg) => el("div.figy", {}, szoveg);

export function osszegzesLap(c) {
  const { olvasott: { fejlec: f }, sz: { nap }, o } = c;
  const nagy = (nev, ertek, osztaly = "") => el("div.nagy", {}, el("span", {}, nev), el(osztaly ? `b.${osztaly}` : "b", {}, ertek));
  const sor = (nev, ertek) => el("div.sor", {}, el("div.nev", {}, nev), el("b", {}, ertek));
  const eredmeny = nagy("Eredmény", ft(o.eredmeny), o.eredmeny < 0 ? "veszteseg" : "nyereseg");
  eredmeny.classList.add("fo-sor");
  const rossz = hibasSorok(c.sz, (id) => c.tetel(id).megnevezes ?? ""), artalan = arNelkul(c.sz);
  const fuvar = fuvarok(nap).filter((x) => x.to > 0 && !x.ar).map((x) => x.kategoria), tetelek = nap.tetelek.filter((r) => r.mennyiseg);
  const mikor = f && !f.torolve && f.modositva ? new Date(f.modositva).toLocaleString("hu-HU", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : null;
  return [
    rossz.length && figy(`Elírt szám, javítsd ki: ${rossz.join(", ")}.`),
    artalan.length && figy(`Nincs ára az árlistában, ezért nem menthető: ${artalan.join(", ")}. Az árat a gépi programban, az Árak lapon lehet beírni.`),
    fuvar.length && figy(`Erre a távolságra nincs fuvardíj, ezért 0 Ft-tal számol: ${fuvar.join(", ")}.`),
    !o.bevetel && o.kiadas > 0 && figy("Bevétel még nincs beírva erre a napra. Így is menthető, és később kiegészíthető."),
    el("section.kartya", {}, nagy("Bevétel", ft(o.bevetel)), nagy("Kiadás", ft(o.kiadas)), el("div.nagy.apro", {}, el("span", {}, "ebből rezsi"), el("span", {}, ft(o.rezsi))), eredmeny),
    el("section.kartya", {}, el("h3", {}, "Bevétel"), tetelek.length ? tetelek.map((r) => { const t = c.tetel(r.tetel_id); return sor(t.megnevezes || "(törölt tétel)", `${szam(r.mennyiseg)} ${t.egyseg ?? ""}`); }) : nincs()),
    el("section.kartya", {}, el("h3", {}, "Kiadás"), o.kategoriak.some(Boolean) ? KATEGORIAK.map((k, i) => (o.kategoriak[i] ? sor(k, ft(o.kategoriak[i])) : null)) : nincs()),
    mikor && el("div.ures", {}, `Utoljára mentve: ${mikor}${f.modositotta_nev ? `, ${f.modositotta_nev}` : ""}`),
    c.piszkos && el("button.elvet", { type: "button", onclick: c.elvet }, "Beírás elvetése"),
  ].filter(Boolean);
}
