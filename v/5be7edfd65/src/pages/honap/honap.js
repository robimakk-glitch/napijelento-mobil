// src/pages/honap/honap.js – Havi nézet: minden nap egy sor (a gépi „Napi bontás” párja); koppintásra a nap nyílik meg
import { el } from "../../shared/components/elemek.js";
import { monogramKor } from "../../shared/components/monogram.js";
import { szam } from "../../shared/nap/megjelenites.js";
import { honapCim, honapEltol, honapSorai } from "../../shared/nap/honap.js";
import { honapOlvas } from "../../shared/services/honap.js";

const NAPNEV = ["V", "H", "K", "Sze", "Cs", "P", "Szo"];
const LEGFELJEBB = 2;                                // ennyi kör fér a nap mellé, a többi „+n”
const forint = (v) => szam(v, 0);
const jel = (v) => (v < 0 ? "veszteseg" : "nyereseg");

/** `felbe`: a nem mentett napok dátumai ezen a munkán. */
export async function honapLap({ kapcsolat, munka, honap, ma, felbe, napra, honapra, munkakhoz }) {
  const o = await honapOlvas(kapcsolat, munka, honap);
  const { sorok, ossz } = honapSorai({ honap, ...o, rezsi: o.munka.rezsi_szazalek, ma });
  const mostani = ma.slice(0, 7), eleje = [o.elso?.slice(0, 7), mostani].filter(Boolean).sort()[0], vege = [o.utolso?.slice(0, 7), mostani].filter(Boolean).sort().at(-1);
  const lepo = (nyil, nev, db, tilt) => el("button.lepo", { type: "button", "aria-label": nev, disabled: tilt, onclick: () => honapra(honapEltol(honap, db)) }, nyil);
  const osszeg = (nev, v, osztaly) => el("div", {}, el("span", {}, nev), el("b", osztaly ? { class: osztaly } : {}, forint(v)));

  const beirok = (nevek) => nevek.length > 0 && el("span.kik", {}, nevek.length > LEGFELJEBB
    ? [monogramKor(nevek[0]), el("span.monogram.tobb", { role: "img", "aria-label": `és még: ${nevek.slice(1).join(", ")}` }, `+${nevek.length - 1}`)] : nevek.map((n) => monogramKor(n)));

  const sor = (n) => {
    const nemMentett = felbe.includes(n.datum), most = n.datum === ma;
    const szoveg = nemMentett ? "Nem mentett beírás" : n.van ? "" : most ? "Ma – koppints a beíráshoz" : n.hianyzik ? "Nincs beírva" : n.unnep ? "ünnepnap" : "";
    const gomb = el("button.oszlopok.nap", { type: "button", "data-datum": n.datum, onclick: () => napra(n.datum) },
      el("span", {}, el("b", {}, String(n.nap)), NAPNEV[n.hetnap], n.rogzitett && beirok(o.kik.get(n.datum) ?? [])),
      n.van && [el("span", {}, n.bevetel ? forint(n.bevetel) : "–"), el("span", {}, n.kiadas ? forint(n.kiadas) : "–"), el("strong", { class: jel(n.eredmeny) }, forint(n.eredmeny))],
      szoveg && el(nemMentett || n.hianyzik ? "span.felirat.figyelj" : "span.felirat", {}, szoveg));
    gomb.classList.toggle("pihen", n.pihen);
    gomb.classList.toggle("ma", most);
    return gomb;
  };

  return el("div.lap-honap", {},
    el("header.fejlec", {}, el("button.munkanev", { type: "button", onclick: munkakhoz }, `‹ ${o.munka.megnevezes || "(névtelen)"}`),
      el("div.honapsor", {}, lepo("‹", "Előző hónap", -1, honap <= eleje), el("b", {}, honapCim(honap)), lepo("›", "Következő hónap", 1, honap >= vege),
        el("button.mai", { type: "button", onclick: () => napra(ma) }, "Mai nap"))),
    el("div.osszesen", {}, osszeg("Bevétel", ossz.bevetel), osszeg("Kiadás", ossz.kiadas), osszeg("Eredmény (Ft)", ossz.eredmeny, jel(ossz.eredmeny))),
    el("div.oszlopok.cimek", { "aria-hidden": "true" }, ["Nap", "Bevétel", "Kiadás", "Eredmény"].map((x) => el("span", {}, x))),
    el("main.napok", {}, sorok.map(sor)));
}
