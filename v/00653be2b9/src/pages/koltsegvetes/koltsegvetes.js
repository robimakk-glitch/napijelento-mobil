// src/pages/koltsegvetes/koltsegvetes.js – Költségvetés: minden tétel szakaszonként, új tétel, és egy tétel mennyiségének, árának javítása
import { el, sav } from "../../shared/components/elemek.js";
import { munkaFejlec } from "../../shared/components/fejlec.js";
import { gyuru } from "../../shared/components/gyuru.js";
import { ujKvTetelLap } from "../../shared/components/uj_kv_tetel.js";
import { allapot, szazalek } from "../../shared/nap/allas.js";
import { elkeszult, munkaKesz, tetelErtek, vegosszeg } from "../../shared/nap/koltsegvetes.js";
import { reszben } from "../../shared/nap/osszegek.js";
import { arFt, ft, szakaszok, szam } from "../../shared/nap/megjelenites.js";
import { talal } from "../../shared/nap/szoveg.js";
import { egyTetel, koltsegvetesOlvas, tetelFelvesz, tetelJavit } from "../../shared/services/koltsegvetes.js";
import { javitasLap } from "./javitas.js";

const LEGFELJEBB = 50, NYITVA = 30;                  // mint a Bevételnél: találat a keresőben · eddig nem csukjuk szakaszokba

/** Az alvállalkozós tétel sávja, a Bevételével egyező; a részben kiadottnál a mi részünk is látszik. A saját tételen nincs. */
function cegSav(t) {
  const nev = String(t.alvallalkozo ?? "").trim(), resze = reszben(t);
  return nev && el("div.ceg", {}, resze && el("span", {}, `Mi · ${szam(100 - t.alv_resz, 2)}%`),
    el("span.be", { title: nev }, el("span.csak-olvasonak", {}, "Alvállalkozó: "), `${nev}${resze ? ` · ${szam(t.alv_resz, 2)}%` : ""}`));
}

/** `foglalt(fv)`: nyitott lapka alatt az app ne frissítsen maga alá. */
export async function koltsegvetesLap({ kapcsolat, munka, vissza, foglalt, elhagyva = () => {} }) {
  const o = await koltsegvetesOlvas(kapcsolat, munka), nyitva = new Set();
  let lapka = null;
  const elok = () => o.tetelek.filter((t) => !t.torolve), osszesen = el("strong"), kor = gyuru(), lista = el("div"), uzenet = el("div.figy", { role: "status", hidden: true });
  foglalt(() => Boolean(lapka));

  function nyit(uj) {
    if (lapka) return;
    lapka = uj; uzenet.hidden = true;
    gyoker.append(lapka); lapka.showModal();
  }
  const zar = () => { lapka = null; };
  /** A szerverről visszakapott sor a listába; a többi adat (cég napi része) a réginél marad. */
  function atvesz(tetel, szoveg = "") {
    const i = o.tetelek.findIndex((t) => t.id === tetel.id);
    if (i < 0) o.tetelek.push(tetel); else o.tetelek[i] = { ...o.tetelek[i], ...tetel };
    if (szoveg) { uzenet.textContent = szoveg; uzenet.hidden = false; }
    rajzol();
    if (szoveg) uzenet.scrollIntoView({ block: "nearest" });
  }
  const javit = (t) => nyit(javitasLap({ tetel: t, kesz: elkeszult(o.tetelek, o.napi).get(t.id) ?? 0, tetelek: o.tetelek, napi: o.napi,
    ment: (latott, uj) => tetelJavit(kapcsolat, munka, latott, uj), olvas: () => egyTetel(kapcsolat, munka, t.id), mentve: atvesz, frissult: (x) => atvesz(x), elhagyva, zar }));
  const ujTetel = () => nyit(ujKvTetelLap({ koltsegvetes: elok(), felvesz: (id, adat) => tetelFelvesz(kapcsolat, munka, id, adat), kesz: atvesz, elhagyva, zar }));

  function sor(t, kesz) {
    const teljes = t.mennyiseg || 0, k = kesz.get(t.id) ?? 0, a = allapot(k, teljes), csik = el("i"), sz = szazalek(k, teljes);
    csik.style.width = `${teljes > 0 ? Math.max(0, Math.min(100, (k / teljes) * 100)) : a === "tul" ? 100 : 0}%`;
    return el("div.tetel", {}, el("div.tetel-fej", {}, el("div.nev", {}, t.megnevezes || "(névtelen)",
      el("small", {}, [t.tetelszam, `${szam(teljes, 6)} ${t.egyseg ?? ""}`.trim() + ` × ${arFt(t.egysegar)}`, t.potmunka && "pótmunka"].filter(Boolean).join(" · "))),
      el("button.javitas", { type: "button", "aria-haspopup": "dialog", "aria-label": `Javítás: ${t.megnevezes ?? ""}`, onclick: () => javit(t) }, "Javítás")),
      cegSav(t),
      el(`div.allas-sav.${a}`, { "aria-hidden": "true" }, csik), el("div.tetel-alj", {}, el("span", {}, `${a === "tul" ? "Túllépve" : "Kész"}: ${sz ?? 0}%`), el("b", {}, ft(tetelErtek(t)))));
  }
  function rajzol() {
    const kv = elok(), kesz = elkeszult(o.tetelek, o.napi), keresett = kereso.value.trim(), rendben = szakaszok(kv);
    osszesen.textContent = ft(vegosszeg(kv)); kor.allit(munkaKesz(o.tetelek, o.napi));
    if (keresett) {
      const jo = rendben.flatMap((s) => s.tetelek).filter((t) => talal(keresett, `${t.tetelszam ?? ""} ${t.megnevezes ?? ""}`));
      return lista.replaceChildren(el("section.kartya", {}, jo.length ? jo.slice(0, LEGFELJEBB).map((t) => sor(t, kesz)) : el("div.ures", {}, "Nincs ilyen tétel a költségvetésben.")),
        ...(jo.length > LEGFELJEBB ? [el("div.ures", {}, `Még ${jo.length - LEGFELJEBB} találat van. Írj be többet a szűkítéshez.`)] : []));
    }
    let resz = null;
    lista.replaceChildren(...(kv.length ? rendben.flatMap((s) => {
      const cim = s.resz && s.resz !== resz ? el("h2.resz", {}, s.resz) : null, kulcs = s.tetelek[0].id;
      resz = s.resz;
      return [cim, ...(kv.length <= NYITVA ? [el("h2", {}, s.cim), el("section.kartya", {}, s.tetelek.map((t) => sor(t, kesz)))]
        : [sav(s.cim, ft(vegosszeg(s.tetelek)), () => s.tetelek.map((t) => sor(t, kesz)), nyitva.has(kulcs), (be) => (be ? nyitva.add(kulcs) : nyitva.delete(kulcs)))])].filter(Boolean);
    }) : [el("div.ures", {}, "Ennek a munkának még nincs költségvetése. Excelből betölteni a gépi programban lehet.")]));
  }
  const kereso = el("input.kereso", { type: "search", "aria-label": "Keresés a költségvetésben", placeholder: "Keresés", oninput: rajzol });
  const gyoker = el("div.lap-koltsegvetes", {}, munkaFejlec("Költségvetés", vissza, `${o.munka.megnevezes || "(névtelen)"} · vissza a hónaphoz`),
    el("main.tartalom", {}, el("section.kartya.osszesen", {}, el("div", {}, el("small", {}, "Költségvetés összesen"), osszesen), kor.elem), uzenet,
      el("div.keresosor", {}, kereso, el("button.uj-kv", { type: "button", "aria-haspopup": "dialog", onclick: ujTetel }, "+ Új tétel")), lista));
  rajzol();
  return gyoker;
}
