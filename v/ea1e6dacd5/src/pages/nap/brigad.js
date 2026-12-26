// src/pages/nap/brigad.js – Brigád beosztás: ki hány órát dolgozott. Az órák a Kiadás bér- és gépsoraiba kerülnek.
import { el, sav } from "../../shared/components/elemek.js";
import { szam } from "../../shared/nap/megjelenites.js";
import { alapOra, brigadIr, brigadLista, tagOra } from "../../shared/nap/szerkesztes.js";
import { pontok, szamMezo } from "./mezo.js";

/** „5 fő · 45 óra"; a napban számolt gép nem adódik az órákhoz. */
export function letszam(nap, egyseg = null) {
  const sorok = nap.brigad.filter((r) => r.ora && (egyseg === null || r.egyseg === egyseg));
  const fo = new Set(sorok.filter((r) => r.kategoria_id < 2).map((r) => JSON.stringify([r.egyseg, r.nev]))).size;
  const gep = new Set(sorok.filter((r) => r.kategoria_id >= 2).map((r) => JSON.stringify([r.egyseg, r.nev]))).size;
  const ora = sorok.filter((r) => r.kategoria_id < 2).reduce((a, r) => a + r.ora, 0);
  return pontok(fo && `${fo} fő`, ora && `${szam(ora)} óra`, gep && `${gep} gép`);
}

export function brigadLap(c) {
  const { sz, b, datum } = c, lista = brigadLista(sz.nap, b.brigad, b.mintak);
  const alap = (tag) => (tag.me === "nap" ? 1 : alapOra(datum));
  const ir = (tag, v) => brigadIr(sz, tag, v, b.mintak);
  const tagSor = (tag) => {
    const nev = tag.nev || tag.megnevezes || "(névtelen)", most = () => tagOra(sz.nap, tag);
    const lep = (jel, cimke, uj) => el("button.lp", { type: "button", "aria-label": `${nev}: ${cimke}`, onclick: () => { ir(tag, uj(most() || 0)); c.valtozas(); } }, jel);
    return el("div.sor.tag", {}, el("div.nev", {}, nev, el("small", {}, pontok(tag.nev && tag.megnevezes, tag.me === "nap" && "napban"))),
      lep("−", "kevesebb", (v) => Math.max(0, v - 1)), szamMezo(c, { nev: `${nev}, ${tag.me}`, ertek: most, ir: (v) => ir(tag, v) }),
      lep("+", "több", (v) => (v ? v + 1 : alap(tag))));
  };
  const sok = lista.reduce((a, e) => a + e.tagok.length, 0) > 12;
  const egysegek = lista.map((e) => {
    const osszeg = el("span", {}, letszam(sz.nap, e.egyseg));
    c.figyel(osszeg, () => { osszeg.textContent = letszam(sz.nap, e.egyseg); });
    const mind = el("button.mas.mind", { type: "button", onclick: () => { for (const t of e.tagok) if (!tagOra(sz.nap, t)) ir(t, alap(t)); c.valtozas(); } }, "Mind teljes nap");
    return sav(e.egyseg || "(névtelen)", osszeg, () => [e.tagok.length > 1 && mind, ...e.tagok.map(tagSor)].filter(Boolean),
      !sok || e.tagok.some((t) => tagOra(sz.nap, t)), () => {});
  });
  const lap = el("dialog.lapka", { "aria-label": "Brigád beosztás" }, el("div.lapka-fej", {}, el("h2", {}, "Ki hány órát dolgozott?")),
    el("div.lapka-test", {}, egysegek.length ? egysegek : el("div.ures", {}, "Ennek a munkának még nincs brigádja. A gépi programban, az Árak / Brigádok lapon lehet felvenni.")),
    el("button.fo", { type: "button", onclick: () => lap.close() }, "Kész"));
  lap.addEventListener("close", () => { lap.remove(); c.rajzol(); });
  return lap;
}
