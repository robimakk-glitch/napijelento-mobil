// src/pages/nap/csere.js – egy kiadás-sor cseréje: a nevére koppintva az árlistából más kerül a helyére
import { el } from "../../shared/components/elemek.js";
import { arFt } from "../../shared/nap/megjelenites.js";
import * as Sz from "../../shared/nap/szerkesztes.js";
import { talal } from "../../shared/nap/szoveg.js";
import { pontok } from "./mezo.js";

const SOK = 8, MAX = 50;                             // ennyi sor fölött van kereső, és ennyi látszik egyszerre

/** `i`: a sor helye a napon, −1: még üres, állandó tétel. */
export function csereLap(c, minta, i) {
  const { sz, b } = c, kat = minta.kategoria_id, nev = minta.megnevezes, mind = Sz.cserelhetok(sz, b.mintak, kat, nev);
  const tilt = Sz.brigadSora(sz, i, kat, nev) ? "Ennek a mennyisége a brigád beosztásából jön. Előbb ott vedd ki, utána lehet cserélni."
    : Sz.csakOsszeg(sz, i) ? "Ennek a sornak csak összege van, mennyisége nincs, ezért innen nem cserélhető. A gépi programban javítsd." : "";
  const kint = Sz.allandok(sz, b.mintak, kat), allando = kint.has(nev);
  const lista = el("div.kartya"), valaszt = (uj) => {
    Sz.koltsegCsere(sz, i, minta, uj, b.mintak, c.datum);
    c.uzenet = ""; lap.close(); c.valtozas(); c.rajzol();
    [...c.gyoker.querySelectorAll("button.nev")].find((g) => g.firstChild.textContent === uj.megnevezes)?.focus({ preventScroll: true });
  };
  const mutat = (q) => {
    const jo = mind.filter((m) => !q || talal(q, m.megnevezes));
    lista.replaceChildren(...jo.slice(0, MAX).map((m) => el("button.csere-sor", { type: "button", disabled: Sz.arHianya(sz, i, m), onclick: () => valaszt(m) }, m.megnevezes,
      el("small", {}, pontok(m.egysegar ? `${arFt(m.egysegar)}${m.egyseg ? ` / ${m.egyseg}` : ""}` : Sz.arHianya(sz, i, m) ? "nincs ára, ezért a beírt mennyiség nem kerülhet rá" : "nincs ára", kint.has(m.megnevezes) && "most is kint van")))),
    ...(jo.length ? [] : [el("div.ures", {}, mind.length ? "Nincs ilyen az árlistában." : "Ebben a csoportban nincs más az árlistán.")]),
    ...(jo.length > MAX ? [el("div.ures", {}, `Még ${jo.length - MAX} találat van. Írj be többet a szűkítéshez.`)] : []));
  };
  const kereso = el("input.kereso", { type: "search", "aria-label": "Keresés az árlistában", placeholder: "Keresés az árlistában", oninput: () => mutat(kereso.value.trim()) });
  mutat("");
  const lap = el("dialog.lapka", { "aria-label": `${nev} helyett` }, el("h2", {}, `${nev} helyett`),
    ...(tilt ? [el("div.figy", {}, tilt)]
      : [mind.length > SOK && kereso, el("div.lapka-test", {}, lista),
        mind.length > 0 && el("p.urlap-tipp.csere-tipp", {}, allando ? "Mentéskor a csere a következő napokra is megmarad, mindenkinél, aki ezen a munkán dolgozik." : "Ez a csere csak erre a napra szól.")].filter(Boolean)),
    el("button.mas", { type: "button", onclick: () => lap.close() }, "Mégse"));
  c.urlap = true;                                    // nyitott lap alatt az app ne frissüljön magától
  lap.addEventListener("close", () => { c.urlap = false; lap.remove(); });
  return lap;
}
