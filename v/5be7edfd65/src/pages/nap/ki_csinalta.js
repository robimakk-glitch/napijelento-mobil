// src/pages/nap/ki_csinalta.js – „Mi · Cég · Mindkettő” a részben kiadott tétel alatt; csak ott látszik, ahol aznap van mennyiség
import { el } from "../../shared/components/elemek.js";
import { alvFigyel, beirtTetelek, CEG, MI, MIND, valasza } from "../../shared/nap/ki_csinalta.js";
import { ft, szam } from "../../shared/nap/megjelenites.js";
import { alvallalkozo } from "../../shared/nap/osszegek.js";
import { szamMezo } from "./mezo.js";

export function kiCsinalta(c, t) {
  const menny = () => c.sz.nap.tetelek.find((r) => r.tetel_id === t.id)?.mennyiseg || 0, egyseg = t.egyseg ?? "";
  const aranyos = () => (menny() * t.alv_resz) / 100;
  const gombok = [[MI, "Mi"], [CEG, t.alvallalkozo.trim()], [MIND, "Mindkettő"]].map(([kulcs, felirat]) => {
    const g = el("button", { type: "button", title: felirat, onclick() {
      c.sz.alv.set(t.id, { valasz: kulcs, kezi: valasza(c, t).kezi });
      c.valtozas();
    } }, felirat);
    return [kulcs, g];
  });
  const mezo = szamMezo(c, { nev: `Ebből a cégé: ${t.megnevezes ?? ""}, ${egyseg}`, ertek: () => valasza(c, t).kezi ?? aranyos(), ir: (v) => c.sz.alv.set(t.id, { valasz: MIND, kezi: v }) });
  const mienk = el("span.mienk"), ebbol = el("div.ebbol", {}, el("span", {}, "Ebből a cégé:"), mezo, el("span", {}, egyseg), mienk);
  const dij = el("div.dij"), figy = el("div.alv-figy", { role: "status" });
  const doboz = el("div.ki-csinalta", {}, el("div.valaszto", { role: "group", "aria-label": "Aznap ki csinálta" }, gombok.map(([, g]) => g)), ebbol, dij, figy);
  const rajzol = () => {
    doboz.hidden = !(menny() > 0);
    if (doboz.hidden) return;
    const { valasz } = valasza(c, t), alv = alvallalkozo(beirtTetelek(c, [t])[0], menny(), c.datum), f = alvFigyel(c, t);
    for (const [k, g] of gombok) { g.classList.toggle("be", k === valasz); g.setAttribute("aria-pressed", String(k === valasz)); }
    ebbol.hidden = valasz !== MIND;
    mienk.textContent = alv ? `a miénk ${szam(menny() - alv.mennyiseg)} ${egyseg}` : "";
    dij.hidden = !alv?.dij;
    dij.textContent = alv ? `A cég díja aznap: ${ft(alv.dij)}` : "";
    figy.textContent = f.keves !== undefined ? `Aznap csak ${szam(f.keves)} ${egyseg} készült.` : f.tobb ? `${szam(f.tobb, 2)} ${egyseg} a cégnek kiadott ${szam(f.kiadott, 2)} fölött.` : "";
  };
  rajzol(); c.figyel(doboz, rajzol);
  return doboz;
}
