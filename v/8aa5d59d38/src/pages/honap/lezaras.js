// src/pages/honap/lezaras.js – a hónap lap alja: munka lezárása (rákérdezéssel) vagy visszanyitása
// A lezárás szűrő, nem zár: a munka kikerül a futók közül, de semmi nem törlődik, és írható marad (mint a gépi programban).
import { el } from "../../shared/components/elemek.js";
import { datumCim } from "../../shared/nap/megjelenites.js";

/** `nemMentett()`: a munka félbehagyott napjai most; `valt(allapot)`: írja a szervert, siker után továbblép, hibát dob. */
export function lezarasResz({ munka, ma, nemMentett, valt }) {
  const lezart = munka.allapot === "lezart";
  let fut = false;
  const hiba = el("div.figy", { role: "alert", hidden: true });
  const szol = (szoveg) => { hiba.textContent = szoveg; hiba.hidden = !szoveg; if (szoveg) hiba.scrollIntoView({ block: "nearest" }); };

  async function kuld(gomb, allapot, kozben) {
    if (fut) return;
    const felirat = gomb.textContent;
    fut = true; gomb.disabled = megse.disabled = true; gomb.textContent = kozben; szol("");
    try { await valt(allapot); } catch (h) {
      console.error(h);
      szol(h.kod ? h.message : "Váratlan hiba történt. Próbáld újra.");
    } finally { fut = false; gomb.disabled = megse.disabled = false; gomb.textContent = felirat; }
  }

  const megse = el("button.mas", { type: "button", autofocus: true, onclick: () => ablak.close() }, "Mégse");
  const zar = el("button.fo", { type: "button", onclick: () => kuld(zar, "lezart", "Lezárás folyamatban…") }, "Lezárás");
  const gombok = el("div.gombok", {}, zar, megse);
  const ablak = el("dialog.kerdes", { "aria-label": "Lezárod a munkát?" }, el("h2", {}, "Lezárod a munkát?"), el("p", {}, el("b", {}, munka.megnevezes || "(névtelen)")),
    el("p", {}, "Kikerül a futó munkák közül, a gépi programban is, mindenkinél. Semmi nem törlődik, és bármikor visszanyitható."), gombok);
  ablak.addEventListener("cancel", (e) => { if (fut) e.preventDefault(); });
  ablak.addEventListener("close", () => { szol(""); resz.append(hiba); });

  const gomb = el("button.mas", { type: "button", onclick() {
    if (lezart) return kuld(gomb, "aktiv", "Visszanyitás folyamatban…");
    const napok = nemMentett();
    if (napok.length) return szol(`Nem mentett beírásod van ezen a munkán: ${napok.sort().map((d) => datumCim(d, ma)).join("; ")}. Előbb mentsd vagy dobd el, utána zárhatod le.`);
    szol(""); gombok.before(hiba); ablak.showModal();
  } }, lezart ? "Munka visszanyitása" : "Munka lezárása");
  const resz = el("section.lezaras", {}, lezart && el("p", {}, "Ez a munka le van zárva."), gomb, hiba, ablak);
  return resz;
}
