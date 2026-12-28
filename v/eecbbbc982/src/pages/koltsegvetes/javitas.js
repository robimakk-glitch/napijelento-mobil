// src/pages/koltsegvetes/javitas.js – „Tétel javítása”: mennyiség és egységár, mentés előtt a régi és az új értékkel
import { el } from "../../shared/components/elemek.js";
import { hibaKiiro, urlapMezo, valtozasSor } from "../../shared/components/uj_kv_tetel.js";
import { mezoErtek, munkaKesz, tetelErtek } from "../../shared/nap/koltsegvetes.js";
import { arFt, ft, szam } from "../../shared/nap/megjelenites.js";

const szaz = (v) => (v === null ? "—" : `${Math.round(v)}%`);
const resz = (kesz, teljes) => (teljes > 0 ? (kesz / teljes) * 100 : null);

/**
 * `kesz`: a tételből eddig elkészült; `tetelek`, `napi`: a munka készültségéhez; `ment(látott, új)`: a `tetelJavit` válasza; `olvas()`: a tétel most;
 * `mentve(tétel, üzenet)`, `frissult(tétel)`: közben más írta át; `elhagyva(szöveg)`: a hiba, ha a lapot a válasz előtt elhagyták; `zar()`: mindig, amikor a lap becsukódik.
 */
export function javitasLap({ tetel, kesz, tetelek, napi, ment, olvas, mentve, frissult, elhagyva, zar }) {
  const elkuldott = [];                              // amire nem jött válasz: ha ez áll a szerveren, az a mi mentésünk
  // Ár nélkül tárolt régi nap a tétel MOSTANI árával számol: a gép ilyenkor rögzíti rajta a régi árat, a telefon nem tudja.
  const arNelkuliNap = napi.some((r) => r.tetel_id === tetel.id && r.mennyiseg && r.egysegar == null);
  let latott = tetel, fut = false, alap;
  const egyseg = tetel.egyseg ?? "", szamos = { inputmode: "decimal", enterkeyhint: "done" };
  const [menny, mennyCimke] = urlapMezo(`Mennyiség${egyseg ? ` (${egyseg})` : ""}`, szamos), [ar, arCimke] = urlapMezo("Egységár (Ft)", szamos);
  const { doboz: hiba, szol } = hibaKiiro({ menny, ar }), ertek = el("div.ertekek", { "aria-live": "polite" }), tipp = el("div.urlap-tipp");
  function betolt() {
    alap = { menny: szam(latott.mennyiseg ?? 0, 6), ar: szam(latott.egysegar ?? 0, 6) };
    menny.value = alap.menny; ar.value = alap.ar;
  }
  const uj = () => ({ mennyiseg: mezoErtek(menny.value, alap.menny, latott.mennyiseg), egysegar: mezoErtek(ar.value, alap.ar, latott.egysegar) });
  function szamol() {
    const u = uj(), rossz = Number.isNaN(u.mennyiseg) || Number.isNaN(u.egysegar), t = { ...latott, ...u };
    ertek.hidden = rossz; tipp.hidden = rossz;
    gomb.disabled = !rossz && !elkuldott.length && u.mennyiseg === latott.mennyiseg && u.egysegar === latott.egysegar;
    if (rossz) return;
    const db = (x) => `${szam(x.mennyiseg, 6)} ${egyseg}`.trim(), munka = (x) => szaz(munkaKesz(tetelek.map((r) => (r.id === x.id ? x : r)), napi));
    ertek.replaceChildren(valtozasSor("Mennyiség", db(latott), db(t)), valtozasSor("Egységár", arFt(latott.egysegar), arFt(t.egysegar)), valtozasSor("Tétel értéke", ft(tetelErtek(latott)), ft(tetelErtek(t))),
      valtozasSor("A tétel készültsége", szaz(resz(kesz, latott.mennyiseg)), szaz(resz(kesz, t.mennyiseg))), valtozasSor("A munka készültsége", munka(latott), munka(t)));
    tipp.replaceChildren(...[
      kesz > (t.mennyiseg || 0) + 1e-6 && el("p.eros", {}, `Ebből már ${szam(kesz, 6)} ${egyseg} elkészült, ez több, mint a beírt mennyiség.`),
      u.egysegar !== latott.egysegar && (latott.anyag_ar != null || latott.dij_ar != null) && el("p.eros", {}, "A tétel anyagár és munkadíj bontása törlődik, mert az új árra már nem igaz."),
      latott.alv_dij > 0 && el("p", {}, `Az alvállalkozó díja nem változik: ${ft(latott.alv_dij)}.`),
      el("p", {}, "A már rögzített napok a saját árukat tartják meg.")].filter(Boolean));
  }
  function varakozik(be) { fut = be; test.inert = be; megse.disabled = gomb.disabled = be; gomb.textContent = be ? "Mentés folyamatban…" : "Mentés"; }

  async function mehet() {
    if (fut) return;
    const u = uj();
    if (Number.isNaN(u.mennyiseg)) return szol("A mennyiség nem jó szám.", "menny");
    if (Number.isNaN(u.egysegar)) return szol("Az egységár nem jó szám.", "ar");
    if (arNelkuliNap && u.egysegar !== latott.egysegar) return szol("Ennek a tételnek van olyan régi napja, amelyhez nincs ár elmentve, ezért az új ár azt a napot is átírná. Az árát a gépi programban írd át.", "ar");
    szol(""); varakozik(true);
    let v;
    try {
      if (elkuldott.length) {
        const most = await olvas();
        if (most && !most.torolve && elkuldott.some((e) => e.mennyiseg === most.mennyiseg && e.egysegar === most.egysegar)) { latott = { ...latott, ...most }; frissult(latott); }
      }
      v = await ment(latott, u);
    } catch (h) {
      console.error(h); elkuldott.push(u);
      if (!lap.isConnected) return elhagyva(`${tetel.megnevezes}: a javítás nem biztos, hogy felkerült. ${h.kod ? h.message : "Váratlan hiba történt."} Nézd meg a Költségvetés lapon.`);
      return szol(`${h.kod ? h.message : "Váratlan hiba történt."} Lehet, hogy nem mentettem el; amit beírtál, itt megmaradt. Nyomd meg újra a Mentés gombot.`);
    } finally { varakozik(false); }
    if (!lap.isConnected && ["utkozes", "torolt"].includes(v.allapot))
      return elhagyva(`${tetel.megnevezes}: a javítás nem került fel, mert a tételt közben máshol ${v.allapot === "torolt" ? "törölték" : "átírták"}.`);
    if (v.allapot === "utkozes") {
      latott = v.tetel; frissult(latott); betolt(); szamol();
      return szol(`Ezt a tételt közben máshol átírták, ezért nem mentettem rá. Most ez áll rajta: ${szam(latott.mennyiseg, 6)} ${egyseg} × ${arFt(latott.egysegar)}. Amit te írtál: ${szam(u.mennyiseg, 6)} ${egyseg} × ${arFt(u.egysegar)}. Ha a tiéd kell, írd be újra.`);
    }
    lap.close();
    if (v.allapot === "torolt") return mentve(v.tetel, `Ezt a tételt közben törölték a költségvetésből, a javítás nem került fel: ${v.tetel.megnevezes}.`);
    mentve(v.tetel, `Elmentve: ${v.tetel.megnevezes}, ${szam(v.tetel.mennyiseg, 6)} ${egyseg} × ${arFt(v.tetel.egysegar)}.`);
  }
  const megse = el("button.mas", { type: "button", onclick: () => lap.close() }, "Mégse"), gomb = el("button.fo", { type: "submit" }, "Mentés");
  const test = el("div.lapka-test", {}, el("div.miez", {}, el("b", {}, [tetel.tetelszam, tetel.megnevezes].filter(Boolean).join(" · ") || "(névtelen)"), el("small", {}, `Eddig kész: ${szam(kesz, 6)} ${egyseg}`)),
    el("div.urlap-ketto", {}, mennyCimke, arCimke), ertek, hiba, tipp);
  const lap = el("dialog.lapka", { "aria-label": "Tétel javítása" }, el("h2", {}, "Tétel javítása"),
    el("form", { novalidate: true, oninput: szamol, onsubmit: (ev) => { ev.preventDefault(); if (!gomb.disabled) mehet(); } }, test, el("div.urlap-gombok", {}, megse, gomb)));
  lap.addEventListener("cancel", (ev) => { if (fut) ev.preventDefault(); });
  lap.addEventListener("close", () => { lap.remove(); zar(); });
  betolt(); szamol();
  return lap;
}
