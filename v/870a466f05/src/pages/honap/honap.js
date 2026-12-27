// src/pages/honap/honap.js – Havi nézet: naptár a napi eredményekkel (a gépi „Napi bontás” számai); koppintásra a nap nyílik meg
import { el } from "../../shared/components/elemek.js";
import { munkaFejlec } from "../../shared/components/fejlec.js";
import { datumCim, ft, szam } from "../../shared/nap/megjelenites.js";
import { honapCim, honapEltol, honapSorai, rovidPenz } from "../../shared/nap/honap.js";
import { gyuru } from "../../shared/components/gyuru.js";
import { munkaKesz, vegosszeg } from "../../shared/nap/koltsegvetes.js";
import { teljesitesOlvas } from "../../shared/services/koltsegvetes.js";
import { lezarasResz } from "./lezaras.js";
import { honapOlvas } from "../../shared/services/honap.js";

const NAPNEV = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
const jel = (v) => (Math.round(v) < 0 ? "veszteseg" : "nyereseg");

/** Egy nap a rácsban. A szín mellett az előjel, a „+” és a ceruza is mutatja az állapotot. */
function cella(n, { ma, felbe, napra }) {
  const nemMentett = felbe.includes(n.datum), most = n.datum === ma, ered = Math.round(n.eredmeny);
  const also = n.van ? rovidPenz(n.eredmeny) : n.rogzitett ? "–" : nemMentett ? "" : n.hianyzik ? "+" : n.unnep ? "ünnep" : most ? "ma" : "";
  const szoveg = [datumCim(n.datum, ma), n.van && `eredmény ${ft(n.eredmeny)}, bevétel ${ft(n.bevetel)}, kiadás ${ft(n.kiadas)}`, n.rogzitett && !n.van && "rögzítve, 0 Ft", n.hianyzik && !nemMentett && "nincs beírva", n.unnep && "ünnepnap", nemMentett && "nem mentett beírás"].filter(Boolean).join(", ");
  const gomb = el("button.nap", { type: "button", "data-datum": n.datum, "aria-label": szoveg, onclick: () => napra(n.datum) },
    el("span.szama", {}, el("b", {}, String(n.nap)), nemMentett && el("i.ceruza", {})), el("span.also", {}, also));
  const allapot = n.van ? (ered < 0 ? "vesztes" : ered > 0 ? "nyertes" : "") : nemMentett ? "felbe" : n.hianyzik ? "hianyzik" : n.pihen ? "pihen" : n.datum > ma ? "jovo" : "";
  if (allapot) gomb.classList.add(allapot);
  if (most) { gomb.classList.add("ma"); gomb.setAttribute("aria-current", "date"); }
  return gomb;
}

/** A „Költségvetés” sor. A készültséghez minden nap kell, ezért az utólag jön meg, és nem tartja fel a hónapot. */
function koltsegvetesSor(kapcsolat, munka, tetelek, nyit) {
  const elok = tetelek.filter((t) => !t.torolve), kor = gyuru();
  teljesitesOlvas(kapcsolat, munka).then((napi) => kor.allit(munkaKesz(tetelek, napi)), (hiba) => { console.error(hiba); kor.allit(null, "A készültség nem érhető el"); });
  return el("button.kartya.kv-sor", { type: "button", onclick: () => nyit() }, kor.elem, el("span.kv-nev", {}, el("b", {}, "Költségvetés"),
    el("small", {}, elok.length ? `${elok.length} tétel · ${ft(vegosszeg(elok))}` : "Még nincs tétele")), el("i", { "aria-hidden": "true" }, "›"));
}

/** `felbe`: a nem mentett napok dátumai ezen a munkán; `nemMentett()`: ugyanez a gombnyomás pillanatában; `valt(allapot, név)`: lezárás, visszanyitás. */
export async function honapLap({ kapcsolat, munka, honap, ma, felbe, napra, honapra, munkakhoz, koltsegvetesre, nemMentett, valt }) {
  const o = await honapOlvas(kapcsolat, munka, honap);
  const { sorok, ossz } = honapSorai({ honap, ...o, rezsi: o.munka.rezsi_szazalek, ma });
  const mostani = ma.slice(0, 7), eleje = [o.elso?.slice(0, 7), mostani].filter(Boolean).sort()[0], vege = [o.utolso?.slice(0, 7), mostani].filter(Boolean).sort().at(-1);
  const lepo = (nyil, nev, db, tilt) => el("button.lepo", { type: "button", "aria-label": nev, disabled: tilt, onclick: () => honapra(honapEltol(honap, db)) }, nyil);
  const mai = sorok.find((n) => n.datum === ma), maiFelbe = felbe.includes(ma);
  const jelek = [["nyertes", "nyereség", sorok.some((n) => n.van)], ["vesztes", "veszteség", sorok.some((n) => n.van)], ["hianyzik", "nincs beírva", sorok.some((n) => n.hianyzik)]].filter(([, , van]) => van);

  return el("div.lap-honap", {}, munkaFejlec(o.munka.megnevezes, munkakhoz),
    el("div.honapsor", {}, lepo("‹", "Előző hónap", -1, honap <= eleje), el("b", {}, honapCim(honap)), lepo("›", "Következő hónap", 1, honap >= vege),
      el("button.mai", { type: "button", onclick: () => napra(ma) }, "Mai nap")),
    el("main.tartalom", {},
      el("section.kartya.osszesen", {}, el("small", {}, "Havi eredmény"), el("strong", { class: jel(ossz.eredmeny) }, ft(ossz.eredmeny)),
        el("div", {}, el("span", {}, "Bevétel ", el("b", {}, szam(ossz.bevetel, 0))), el("span", {}, "Kiadás ", el("b", {}, szam(ossz.kiadas, 0))))),
      el("div.racs", {}, NAPNEV.map((x) => el("span.napnev", { "aria-hidden": "true" }, x)),
        Array.from({ length: (sorok[0].hetnap + 6) % 7 }, () => el("span")), sorok.map((n) => cella(n, { ma, felbe, napra }))),
      el("div.jelmagyarazat", {}, sorok.some((n) => n.van) && el("span", {}, "Eredmény ezer Ft-ban"), jelek.map(([osztaly, nev]) => el("span", {}, el(`i.${osztaly}`, { "aria-hidden": "true" }), nev)),
        sorok.some((n) => n.rogzitett && !n.van) && el("span", {}, "– rögzítve, 0 Ft"), sorok.some((n) => felbe.includes(n.datum)) && el("span", {}, el("i.ceruza", { "aria-hidden": "true" }), "nem mentett")),
      mai && el("section.kartya.mai-kartya", {}, el("div", {}, el("b", {}, datumCim(ma, ma)), maiFelbe && el("small", {}, "Nem mentett beírásod van")),
        el("button.fo", { type: "button", onclick: () => napra(ma) }, maiFelbe ? "Folytatás" : mai.rogzitett ? "Megnyitás" : "Beírás")),
      koltsegvetesSor(kapcsolat, munka, o.osszesTetel, koltsegvetesre),
      lezarasResz({ munka: o.munka, ma, nemMentett, valt: (allapot) => valt(allapot, o.munka.megnevezes || "(névtelen)") })));
}
