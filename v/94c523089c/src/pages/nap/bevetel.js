// src/pages/nap/bevetel.js – Bevétel: kereső, a mai és legutóbbi tételek, alatta a teljes költségvetés
import { el } from "../../shared/components/elemek.js";
import { arFt, ft, szakaszok } from "../../shared/nap/megjelenites.js";
import { tetelIr } from "../../shared/nap/szerkesztes.js";
import { beiroSor, nincs, pontok, talal } from "./mezo.js";

const LEGFELJEBB = 50;

function tetelSora(c, t) {
  const sora = () => c.sz.nap.tetelek.find((r) => r.tetel_id === t.id);
  return beiroSor(c, { nev: t.megnevezes, egyseg: t.egyseg ?? "", ertek: () => sora()?.mennyiseg, ir: (v) => tetelIr(c.sz, t, v),
    alatta: () => { const r = sora(), ar = r?.egysegar ?? t.egysegar ?? 0; return pontok(t.tetelszam, `${arFt(ar)}${t.egyseg ? ` / ${t.egyseg}` : ""}`, r?.mennyiseg && ft(ar * r.mennyiseg)); } });
}

export function bevetelLap(c) {
  const { olvasott: { koltsegvetes }, sz, b } = c, lista = el("div");
  const alap = () => {
    const napi = new Set(sz.nap.tetelek.map((r) => r.tetel_id)), elok = new Map(koltsegvetes.map((t) => [t.id, t]));
    const felso = [...[...napi].map((id) => c.tetel(id)), ...b.legutobbi.filter((id) => !napi.has(id) && elok.has(id)).map((id) => elok.get(id))];
    let resz = null;
    return [el("section.kartya", {}, el("h3", {}, "Mai és legutóbbi tételek"), felso.length ? felso.map((t) => tetelSora(c, t)) : nincs()),
      el("h2", {}, "Teljes költségvetés"),
      ...(koltsegvetes.length ? szakaszok(koltsegvetes).flatMap((s, i) => {
        const cim = s.resz && s.resz !== resz ? el("h2.resz", {}, s.resz) : null;
        resz = s.resz;
        return [cim, c.savval(`s${i}`, s.cim, `${s.tetelek.length} tétel`, () => s.tetelek.map((t) => tetelSora(c, t)))].filter(Boolean);
      }) : [el("div.ures", {}, "Ennek a munkának még nincs költségvetése.")])];
  };
  const rendben = szakaszok(koltsegvetes).flatMap((s) => s.tetelek);
  const kereso = el("input.kereso", { type: "search", "aria-label": "Tétel keresése", placeholder: "Keresés név vagy tételszám szerint", oninput() {
    const q = kereso.value.trim();
    if (!q) return lista.replaceChildren(...alap());
    const jo = rendben.filter((t) => talal(q, `${t.tetelszam ?? ""} ${t.megnevezes ?? ""}`));
    lista.replaceChildren(el("section.kartya", {}, jo.length ? jo.slice(0, LEGFELJEBB).map((t) => tetelSora(c, t)) : el("div.ures", {}, "Nincs ilyen tétel a költségvetésben.")),
      ...(jo.length > LEGFELJEBB ? [el("div.ures", {}, `Még ${jo.length - LEGFELJEBB} találat van. Írj be többet a szűkítéshez.`)] : []));
  } });
  lista.append(...alap());
  return [kereso, lista];
}
