// src/pages/nap/kiadas.js – Kiadás: előző nap átvétele, brigád, és a 12 kiadáscsoport lenyitható sávként
import { el } from "../../shared/components/elemek.js";
import { arFt, datumCim, ft, KATEGORIAK, szam } from "../../shared/nap/megjelenites.js";
import { IDEGEN_SZOLG } from "../../shared/nap/osszegek.js";
import * as Sz from "../../shared/nap/szerkesztes.js";
import { brigadLap, letszam } from "./brigad.js";
import { talal } from "../../shared/nap/szoveg.js";
import { csereLap } from "./csere.js";
import { beiroSor, nincs, pontok } from "./mezo.js";
import { ujTetelLap } from "./uj_tetel.js";

const ALAP_FUVAR = "Nyerges";                        // km-díj nélküli munkán a gépi lap is ezt az egyet kínálja

const nyit = (c, l) => { c.gyoker.append(l); l.showModal(); };

/** `i`: a sor helye a napon, −1: még nincs rajta, az első beírás teszi fel. `cserelheto`: a nevére koppintva más kerülhet a helyére. */
function koltsegSora(c, minta, i, cserelheto = false) {
  const { sz } = c, sora = () => sz.nap.koltsegek[i], elso = i < 0 || i === Sz.elsoSor(sz.nap, minta.kategoria_id, minta.megnevezes);
  const sor = beiroSor(c, {
    nev: minta.megnevezes, egyseg: sora()?.egyseg ?? minta.egyseg ?? "", csere: cserelheto ? () => nyit(c, csereLap(c, minta, i)) : null,
    ertek: () => sora()?.mennyiseg,
    ir: (v) => { Sz.koltsegIr(sz, i, minta, v); if (i < 0) i = Sz.elsoSor(sz.nap, minta.kategoria_id, minta.megnevezes); },
    alatta: () => {
      const r = sora(), ar = r?.egysegar ?? minta.egysegar, me = r?.egyseg ?? minta.egyseg;
      const brigad = elso ? Sz.brigadOssz(sz.nap, minta.kategoria_id, minta.megnevezes) : null;
      return pontok(ar ? `${arFt(ar)}${me ? ` / ${me}` : ""}` : r?.mennyiseg ? "nincs ára, nem menthető" : "nincs ára", r?.ertek && ft(r.ertek), brigad && `${szam(brigad)} a brigádból`);
    },
  });
  const artalan = () => { sor.classList.toggle("artalan", !(sora()?.egysegar ?? minta.egysegar)); };
  artalan(); c.figyel(sor, artalan);
  return sor;
}

/** A csoport többi árlistás sora, gombra nyílik; hosszú listánál keresővel. */
function tobbi(c, sorok) {
  if (!sorok.length) return null;
  const doboz = el("div");
  const lista = el("div"), mutat = (q) => {
    const jo = sorok.filter((m) => !q || talal(q, m.megnevezes));
    lista.replaceChildren(...jo.slice(0, 50).map((m) => koltsegSora(c, m, Sz.elsoSor(c.sz.nap, m.kategoria_id, m.megnevezes))),
      ...(jo.length ? [] : [el("div.ures", {}, "Nincs ilyen az árlistában.")]), ...(jo.length > 50 ? [el("div.ures", {}, `Még ${jo.length - 50} találat van. Írj be többet a szűkítéshez.`)] : []));
  };
  const kereso = el("input.kereso", { type: "search", "aria-label": "Keresés az árlistában", placeholder: "Keresés az árlistában", oninput: () => mutat(kereso.value.trim()) });
  doboz.append(el("button.tovabbi", { type: "button", onclick: () => { doboz.replaceChildren(...(sorok.length > 8 ? [el("div.kereso-hely", {}, kereso)] : []), lista); mutat(""); (sorok.length > 8 ? kereso : lista.querySelector("input")).focus(); } },
    `+ Másik az árlistából (${sorok.length})`));
  return doboz;
}

function fuvarok(c) {
  const { sz, b } = c, dijas = [...new Set(b.dijak.map((d) => d.kategoria))], most = Sz.fuvarok(sz.nap);
  const mind = dijas.length ? dijas : [ALAP_FUVAR], szabad = mind.filter((k) => !most.some((f) => f.kategoria === k));
  const blokk = ({ kategoria: k }) => {
    const f = () => Sz.fuvarok(sz.nap).find((x) => x.kategoria === k) ?? { km: 0, to: 0, ar: 0 };
    const valaszto = el("select", { "aria-label": "Fuvar fajtája", onchange: () => { Sz.fuvarKategoria(sz, k, valaszto.value, b.dijak); c.valtozas(); c.rajzol(); } },
      [k, ...szabad].map((x) => el("option", { value: x, selected: x === k }, x)));
    const mezo = (nev, egyseg, melyik, alatta) => beiroSor(c, { nev, egyseg, alatta, ertek: () => f()[melyik], ir: (v) => Sz.fuvarIr(sz, k, melyik, v, b.dijak) });
    return el("div.fuvar", {}, el("div.sor", {}, valaszto, el("button.torol", { type: "button", "aria-label": `${k} fuvar törlése`, onclick: () => { Sz.fuvarTorol(sz, k); c.valtozas(); c.rajzol(); } }, "Törlés")),
      mezo("Távolság", "km", "km", () => { const { km, ar } = f(); return ar ? `${arFt(ar)} / t` : km ? "erre a távolságra nincs ár" : "egész km"; }),
      mezo("Mennyiség", "t", "to", () => { const { to, ar } = f(); return to && ar ? ft(to * ar) : ""; }));
  };
  const uj = most.length < Sz.MAX_FUVAR && szabad.length
    && el("button.tovabbi", { type: "button", onclick: () => { Sz.fuvarIr(sz, szabad[0], "km", 0, b.dijak); c.rajzol(); } }, "+ Fuvar hozzáadása");
  return [...most.map(blokk), uj].filter(Boolean);
}

function kategoria(c, k) {
  const { sz, b, o } = c, napi = sz.nap.koltsegek.map((r, i) => [r, i]).filter(([r]) => r.kategoria_id === k && !Sz.fuvarBont(r));
  const nevek = new Set(napi.map(([r]) => r.megnevezes)), lista = [];
  for (const m of b.mintak) if (m.kategoria_id === k && m.megnevezes && !nevek.has(m.megnevezes)) { nevek.add(m.megnevezes); lista.push(m); }
  const fix = Sz.allandok(sz, b.mintak, k), helye = (m) => sz.cserek.find((x) => x.kat === k && x.uj === m.megnevezes)?.regi ?? m.megnevezes;   // a cserélt a régi helyén áll
  lista.sort((x, y) => Sz.nevSorrend(helye(x), helye(y)));
  const minta = (r) => b.mintak.find((m) => m.kategoria_id === k && m.megnevezes === r.megnevezes) ?? r;
  const ki = [...(k === Sz.IDEGEN_FUVAR ? fuvarok(c) : []), ...napi.map(([r, i]) => koltsegSora(c, minta(r), i, Boolean(r.megnevezes))),
    ...lista.filter((m) => fix.has(m.megnevezes) || m.friss).map((m) => koltsegSora(c, m, -1, fix.has(m.megnevezes))),
    ...(k === IDEGEN_SZOLG ? o.alvSorok.map((a) => el("div.sor", {}, el("div.nev", {}, a.tetel.megnevezes || "(névtelen)",
      el("small", {}, pontok(a.tetel.alvallalkozo || "Alvállalkozó", "a bevételből számolva", ft(a.dij)))), el("b", {}, `${szam(a.mennyiseg)} ${a.tetel.egyseg ?? ""}`))) : []),
    tobbi(c, lista.filter((m) => !fix.has(m.megnevezes) && !m.friss))].filter(Boolean);
  return ki.length ? ki : [nincs()];
}

function atvetel(c) {
  const { sz, b, datum, ma } = c;
  if (!b.elozo || !Sz.atveheto(sz.nap)) return null;
  const { brigad, koltsegek } = Sz.atvehetoSorok(b.elozo), gep = koltsegek.filter((r) => r.kategoria_id >= 2).length;
  const mi = [letszam({ brigad: brigad.filter((r) => r.kategoria_id < 2), koltsegek }, b), gep && `${gep} gép`].filter(Boolean).join(", ") || "a kézzel beírt bérek";
  const gomb = el("button.atvetel", { type: "button", onclick: () => {
    if (!Sz.atveheto(sz.nap)) return;                // közben kézzel írtak be embert vagy gépet: azt nem írhatja felül
    const kimaradt = Sz.elozoAtvesz(sz, b.elozo, datum, b.brigad, b.mintak);
    c.uzenet = kimaradt.length ? `Kimaradt, mert már nincs a munka brigádjában: ${kimaradt.join(", ")}.` : "Átvettem. Nézd át, és csak az eltérést javítsd.";
    c.valtozas(); c.rajzol();
  } }, el("b", {}, "Előző nap átvétele"), el("span", {}, `${datumCim(b.elozo.datum, ma)}: ${mi}`));
  c.figyel(gomb, () => { gomb.hidden = !Sz.atveheto(sz.nap); });
  return gomb;
}

export function kiadasLap(c) {
  const { sz } = c, felirat = () => letszam(sz.nap, c.b) || "Még senki nincs beírva";
  return [
    atvetel(c),
    el("div.brigadsor", {}, el("button.brigad", { type: "button", onclick: () => nyit(c, brigadLap(c)) },
      el("div", {}, el("b", {}, "Brigád beosztás"), el("span", {}, felirat())), el("i", { "aria-hidden": "true" }, "›")),
      el("button.uj-tetel", { type: "button", "aria-haspopup": "dialog", onclick: () => nyit(c, ujTetelLap(c)) }, "+ Új tétel")),
    el("h2", {}, "Kiadások"),
    ...KATEGORIAK.map((cim, k) => {
      const osszeg = el("span"), kiir = () => { osszeg.textContent = c.o.kategoriak[k] ? ft(c.o.kategoriak[k]) : ""; };
      kiir(); c.figyel(osszeg, kiir);
      return c.savval(`k${k}`, cim, osszeg, () => kategoria(c, k));
    }),
  ].filter(Boolean);
}
