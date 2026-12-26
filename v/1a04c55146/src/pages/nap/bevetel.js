// src/pages/nap/bevetel.js – Bevétel: kereső, a legutóbbi tételek sávja, alatta a teljes költségvetés
import { el } from "../../shared/components/elemek.js";
import { arFt, ft, szakaszok, szam } from "../../shared/nap/megjelenites.js";
import { hatraSzoveg, jelzesSzoveg, napiAllas, szazalek } from "../../shared/nap/allas.js";
import { tetelIr } from "../../shared/nap/szerkesztes.js";
import { beiroSor, pontok, talal } from "./mezo.js";

const LEGFELJEBB = 50, LEGUTOBBI = 8;

/** A tétel állása a nap végén, az épp beírt számmal együtt; null, amíg a többi nap nem jött meg. */
function allasa(c, t) {
  if (!(c.elozmeny instanceof Map)) return null;
  const mai = c.sz.nap.tetelek.find((r) => r.tetel_id === t.id)?.mennyiseg || 0;
  return napiAllas({ korabbi: t.korabbi || 0, elozmeny: c.elozmeny.get(t.id) ?? [], datum: c.datum, mai, teljes: t.mennyiseg || 0 });
}

/** Sáv, alatta: mennyi készült el a költségvetésből, és mennyi van hátra. */
function allasSora(c, t) {
  const doboz = el("div.allas"), teljes = t.mennyiseg || 0, egyseg = t.egyseg ?? "";
  const rajzol = () => {
    const a = allasa(c, t);
    doboz.hidden = !a || !t.megnevezes;              // a költségvetésből hiányzó tételnek nincs mihez mérni
    if (doboz.hidden) return;
    const sz = szazalek(a.osszes, teljes), tul = a.allapot === "tul", hatra = hatraSzoveg(a, teljes, egyseg), jelzes = jelzesSzoveg(a, teljes, egyseg, c.datum);
    doboz.className = `allas ${tul || a.jelzes === "kesobb_tul" ? "tul" : a.allapot === "kesz" || a.jelzes === "kesobb_kesz" ? "megvan" : ""}`;
    const csik = el("i"); csik.style.width = `${Math.min(100, sz ?? 0)}%`;
    doboz.replaceChildren(el("div.allas-sav", { "aria-hidden": "true" }, csik),
      el("div.allas-sor", {}, el("span", {}, `Kész: ${szam(a.osszes, 6)} / ${szam(teljes, 6)} ${egyseg}`.trim() + (sz === null ? "" : ` (${sz}%)`)),
        el("b", {}, tul ? `Túllépve: ${hatra.replace("-", "")}` : /^[\d-]/.test(hatra) ? `Hátra: ${hatra}` : hatra)),
      ...(jelzes ? [el("div.jelzes", {}, jelzes)] : []));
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
  sor.classList.add("allasos"); sor.append(allasSora(c, t));
  return sor;
}

/**
 * A legutóbbi tételek sávja: elöl, ami a napon már be van írva, utána a korábbi napok tételei. Ami már a mai nap nélkül is
 * elkészült (vagy később készül el), kimarad: ahhoz nincs mit beírni.
 */
function legutobbiSav(c, elok) {
  const { sz, b } = c, beirt = (id) => sz.nap.tetelek.some((r) => r.tetel_id === id && r.mennyiseg);
  const napi = [...new Set(sz.nap.tetelek.map((r) => r.tetel_id))];       // a megnyitáskori állapot: gépelés közben ne ugráljanak a sorok
  const vanHatra = (t) => {
    if (!(c.elozmeny instanceof Map)) return true;
    const a = napiAllas({ korabbi: t.korabbi || 0, elozmeny: c.elozmeny.get(t.id) ?? [], datum: c.datum, mai: 0, teljes: t.mennyiseg || 0 });
    return !["kesz", "tul"].includes(a.allapot) && !["kesobb_kesz", "kesobb_tul"].includes(a.jelzes);
  };
  const lista = () => [...napi, ...b.legutobbi.filter((id) => !napi.includes(id) && elok.has(id) && (beirt(id) || vanHatra(elok.get(id)))).slice(0, LEGUTOBBI)];
  const db = el("span"), darab = () => { db.textContent = `${lista().length} tétel`; };
  darab(); c.figyel(db, darab);
  return c.savval("legutobbi", "Legutóbbi tételek", db, () => {
    const doboz = el("div");
    let mostani = null;
    const rajzol = () => {                           // csak akkor épül újra, ha a többi nap adata megjött, és épp nem ide írnak
      const idk = lista(), uj = idk.join();
      if (uj === mostani || doboz.contains(document.activeElement)) return;
      mostani = uj;
      doboz.replaceChildren(...(idk.length ? idk.map((id) => tetelSora(c, c.tetel(id))) : [el("div.ures", {}, "Itt a legutóbb használt, még nem kész tételek jelennek meg.")]));
    };
    rajzol(); c.figyel(doboz, rajzol);
    return [doboz];
  });
}

export function bevetelLap(c) {
  const { olvasott: { koltsegvetes } } = c, elok = new Map(koltsegvetes.map((t) => [t.id, t])), lista = el("div");
  const nemJott = el("div.figy", { role: "status", hidden: c.elozmeny !== "hiba" }, "Most nem látszik, miből mennyi van hátra: nem jöttek meg a többi nap adatai. Beírni és menteni így is tudsz.");
  c.figyel(nemJott, () => { nemJott.hidden = c.elozmeny !== "hiba"; });
  const alap = () => {
    let resz = null;
    return [legutobbiSav(c, elok),
      el("h2", {}, "Teljes költségvetés"),
      ...(koltsegvetes.length ? szakaszok(koltsegvetes).flatMap((s, i) => {
        const cim = s.resz && s.resz !== resz ? el("h2.resz", {}, s.resz) : null;
        resz = s.resz;
        return [cim, c.savval(`s${i}`, s.cim, keszDb(c, s.tetelek), () => s.tetelek.map((t) => tetelSora(c, t)))].filter(Boolean);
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
  return [nemJott, kereso, lista];
}
