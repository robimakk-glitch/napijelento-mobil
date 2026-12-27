// src/shared/components/uj_kv_tetel.js – „Új tétel a költségvetésbe”: a Költségvetés lapról és a Bevételből is nyílik
import { ujEllenoriz, valaszthatok, vegosszeg } from "../nap/koltsegvetes.js";
import { arFt, ft, szam } from "../nap/megjelenites.js";
import { szamBe } from "../nap/szerkesztes.js";
import { el } from "./elemek.js";

const EGYSEGEK = ["m", "m2", "m3", "t", "db", "óra", "készlet"];
/** Egy felirat és a mezője: [mező, címke]. */
export const urlapMezo = (cimke, tul) => { const m = el("input", { type: "text", autocomplete: "off", ...tul }); return [m, el("label.urlap-mezo", {}, cimke, m)]; };
/** Hibaüzenet a lap alján, a hibás mező pirosra állítva. */
export function hibaKiiro(mezok) {
  const doboz = el("div.figy.hiba", { role: "alert", hidden: true });
  return { doboz, szol(szoveg, melyik = null) {
    for (const [k, m] of Object.entries(mezok)) { m.classList.toggle("hibas", k === melyik); m.setAttribute("aria-invalid", String(k === melyik)); }
    doboz.hidden = !szoveg; doboz.textContent = szoveg;
    if (melyik) mezok[melyik].focus(); else if (szoveg) doboz.scrollIntoView({ block: "nearest" });
  } };
}
/** „régi → új” sor; ha nem változott, csak az érték. */
export const valtozasSor = (nev, regi, uj) => el("div", {}, el("span", {}, nev), el("span", {}, regi !== null && regi !== uj && el("s", {}, `${regi} → `), el("b", {}, uj)));

/**
 * `koltsegvetes`: az élő tételek; `felvesz(id, adat)`: { tetel, mar }; `kesz(tetel, üzenet)`: siker után, a lap becsukása után is lefut;
 * `elhagyva(szöveg)`: a hiba, ha a lapot a válasz előtt elhagyták; `zar()`: mindig, amikor a lap becsukódik.
 */
export function ujKvTetelLap({ koltsegvetes, felvesz, kesz, elhagyva, zar }) {
  const id = crypto.randomUUID(), hova = valaszthatok(koltsegvetes), eddig = vegosszeg(koltsegvetes), szamos = { inputmode: "decimal" };
  const probak = new Set();
  let fut = false;
  const [nev, nevCimke] = urlapMezo("Megnevezés", { maxlength: 200, enterkeyhint: "next" });
  const [egyseg, egysegCimke] = urlapMezo("Egység", { maxlength: 20, autocapitalize: "off", list: "kv-egysegek" });
  const [menny, mennyCimke] = urlapMezo("Mennyiség", szamos), [ar, arCimke] = urlapMezo("Egységár (Ft)", szamos);
  const szakasz = el("select", {}, hova.map((s, i) => el("option", { value: i }, s.cim))), pot = el("input", { type: "checkbox" });
  pot.checked = true;
  const { doboz: hiba, szol } = hibaKiiro({ nev, menny, ar }), ertek = el("div.ertekek", { "aria-live": "polite" });
  const mit = () => ujEllenoriz({ nev: nev.value, egyseg: egyseg.value, menny: menny.value, ar: ar.value, szekcio: hova[szakasz.value].szekcio, potmunka: pot.checked });
  function szamol() {
    const e = szamBe(menny.value) * szamBe(ar.value) || 0;
    ertek.replaceChildren(valtozasSor("Tétel értéke", null, ft(e)), valtozasSor("Költségvetés", ft(eddig), ft(eddig + e)));
  }
  function varakozik(be) {
    fut = be; test.inert = be; megse.disabled = gomb.disabled = be;
    gomb.textContent = be ? "Felvétel folyamatban…" : "Felveszem";
  }
  async function mehet() {
    if (fut) return;
    const { adat, mezo, hiba: gond } = mit();
    if (gond) return szol(gond, mezo);
    szol(""); varakozik(true); probak.add(JSON.stringify(adat));
    let v;
    try { v = await felvesz(id, adat); } catch (h) {
      console.error(h);
      if (!lap.isConnected) return elhagyva(`${adat.megnevezes}: nem biztos, hogy felkerült a költségvetésbe. ${h.kod ? h.message : "Váratlan hiba történt."} Nézd meg a Költségvetés lapon.`);
      return szol(h.kod === "letezik" ? h.message : `${h.kod ? h.message : "Váratlan hiba történt."} A tétel lehet, hogy nem került fel; amit beírtál, itt megmaradt. Nyomd meg újra a Felveszem gombot, kétszer nem kerül fel.`);
    } finally { varakozik(false); }
    const t = v.tetel, mas = v.mar && (probak.size > 1 || ["megnevezes", "egyseg", "mennyiseg", "egysegar"].some((k) => (t[k] ?? null) !== (adat[k] ?? null)));
    const latszik = lap.isConnected, uzenet = mas ? `A tétel már az előző próbálkozásra felkerült, akkori adatokkal: ${t.megnevezes}, ${szam(t.mennyiseg, 6)} ${t.egyseg ?? ""} × ${arFt(t.egysegar)}, ${t.szekcio ?? "szakasz nélkül"}. Ha más kell, a Költségvetés lapon javítsd.`
      : `Felvettem a költségvetésbe: ${[t.tetelszam, t.megnevezes].filter(Boolean).join(" · ")}.${v.dupla ? " Figyelem: ugyanezt a tételt közben más is felvette, így kétszer szerepel. Az egyiket a gépi programban törölni kell." : ""}`;
    lap.close();
    kesz(t, uzenet);
    if (!latszik && (mas || v.dupla)) elhagyva(uzenet);
  }
  const megse = el("button.mas", { type: "button", onclick: () => lap.close() }, "Mégse"), gomb = el("button.fo", { type: "submit" }, "Felveszem");
  const test = el("div.lapka-test", {}, nevCimke, el("label.urlap-mezo", {}, "Szakasz", szakasz), el("div.urlap-harom", {}, egysegCimke, mennyCimke, arCimke),
    el("datalist", { id: "kv-egysegek" }, EGYSEGEK.map((e) => el("option", { value: e }))), el("label.urlap-pipa", {}, pot, "Utólag megrendelt pótmunka"), ertek, hiba,
    el("div.urlap-tipp", {}, "A gépi programban a következő szinkronnál jelenik meg."));
  const lap = el("dialog.lapka", { "aria-label": "Új tétel a költségvetésbe" }, el("h2", {}, "Új tétel a költségvetésbe"),
    el("form", { novalidate: true, oninput: szamol, onsubmit: (ev) => { ev.preventDefault(); mehet(); } }, test, el("div.urlap-gombok", {}, megse, gomb)));
  lap.addEventListener("cancel", (ev) => { if (fut) ev.preventDefault(); });
  lap.addEventListener("close", () => { lap.remove(); zar(); });
  szamol();
  return lap;
}
