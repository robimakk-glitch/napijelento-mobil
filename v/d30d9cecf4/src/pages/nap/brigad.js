// src/pages/nap/brigad.js – Brigád beosztás: ki hány órát dolgozott. Az órák a Kiadás bér- és gépsoraiba kerülnek.
import { el, sav } from "../../shared/components/elemek.js";
import { szam } from "../../shared/nap/megjelenites.js";
import { alapOra, brigadIr, brigadLista, napban, tagOra } from "../../shared/nap/szerkesztes.js";
import { pontok, szamMezo } from "./mezo.js";

/** „5 fő · 45 óra · 1 nap · 1 gép"; a napban mért ember és a gép nem adódik az órákhoz. */
export function letszam(nap, b, egyseg = null) {
  const sorok = nap.brigad.filter((r) => r.ora && (egyseg === null || r.egyseg === egyseg));
  const fo = new Set(sorok.filter((r) => r.kategoria_id < 2).map((r) => JSON.stringify([r.egyseg, r.nev]))).size;
  const gep = new Set(sorok.filter((r) => r.kategoria_id >= 2).map((r) => JSON.stringify([r.egyseg, r.nev]))).size;
  const ossz = (napos) => sorok.filter((r) => r.kategoria_id < 2 && napban(nap, r, b) === napos).reduce((a, r) => a + r.ora, 0), ora = ossz(false), napok = ossz(true);
  return pontok(fo && `${fo} fő`, ora && `${szam(ora)} óra`, napok && `${szam(napok)} nap`, gep && `${gep} gép`);
}

export function brigadLap(c) {
  const { sz, b, datum } = c, lista = brigadLista(sz.nap, b.brigad, b.mintak);
  const alap = (tag) => (tag.me === "nap" ? 1 : alapOra(datum));
  const ir = (tag, v) => brigadIr(sz, tag, v, b.mintak);
  // Kivételkor megjegyezzük a beírt órát: a véletlenül kivett, majd visszatett ember ne az alap órával jöjjön vissza.
  const volt = new Map();
  const beki = (tag, be) => {
    const most = tagOra(sz.nap, tag);
    if (be) { if (!most) ir(tag, volt.get(tag) ?? alap(tag)); } else { if (most) volt.set(tag, most); ir(tag, 0); }
  };
  /** Pipa a `tagok`-hoz: mind bent = pipa, egy része = vonal. Bepipálva mindenki bekerül, aki még nincs bent. */
  const pipa = (tagok, nev) => {
    const p = el("input.pipa-negyzet", { type: "checkbox", "aria-label": nev, onchange: () => { for (const t of tagok) beki(t, p.checked); c.valtozas(); } });
    const allas = () => { const bent = tagok.filter((t) => tagOra(sz.nap, t)).length; p.checked = bent > 0 && bent === tagok.length; p.indeterminate = bent > 0 && bent < tagok.length; };
    allas(); c.figyel(p, allas);
    return p;
  };
  const tagSor = (tag) => {
    const nev = tag.nev || tag.megnevezes || "(névtelen)", most = () => tagOra(sz.nap, tag);
    const lep = (jel, cimke, uj) => el("button.lp", { type: "button", "aria-label": `${nev}: ${cimke}`, onclick: () => { ir(tag, uj(most() || 0)); c.valtozas(); } }, jel);
    return el("div.sor.tag", {}, el("label.nev", {}, pipa([tag], `${nev} dolgozott`), el("span", {}, nev, el("small", {}, pontok(tag.nev && tag.megnevezes, tag.me === "nap" && "napban")))),
      lep("−", "kevesebb", (v) => Math.max(0, v - 1)), szamMezo(c, { nev: `${nev}, ${tag.me}`, ertek: most, ir: (v) => ir(tag, v) }),
      lep("+", "több", (v) => (v ? v + 1 : alap(tag))));
  };
  const sok = lista.reduce((a, e) => a + e.tagok.length, 0) > 12;
  const egysegek = lista.map((e) => {
    const osszeg = el("span", {}, letszam(sz.nap, b, e.egyseg));
    c.figyel(osszeg, () => { osszeg.textContent = letszam(sz.nap, b, e.egyseg); });
    const nev = e.egyseg || "(névtelen)", kartya = sav(nev, osszeg, () => e.tagok.map(tagSor), !sok || e.tagok.some((t) => tagOra(sz.nap, t)), () => {});
    const nyito = kartya.firstChild, mind = pipa(e.tagok, `${nev}: mindenki`);
    mind.addEventListener("change", () => { if (mind.checked && nyito.getAttribute("aria-expanded") === "false") nyito.click(); });   // lássa, kit vehet ki
    kartya.prepend(el("div.brigadfej", {}, el("label.pipa-hely", {}, mind), nyito));
    return kartya;
  });
  const lap = el("dialog.lapka", { "aria-label": "Brigád beosztás" }, el("div.lapka-fej", {}, el("h2", {}, "Ki hány órát dolgozott?")),
    el("div.lapka-test", {}, egysegek.length ? egysegek : el("div.ures", {}, "Ennek a munkának még nincs brigádja. A gépi programban, az Árak / Brigádok lapon lehet felvenni.")),
    el("button.fo", { type: "button", onclick: () => lap.close() }, "Kész"));
  lap.addEventListener("close", () => { lap.remove(); c.rajzol(); });
  return lap;
}
