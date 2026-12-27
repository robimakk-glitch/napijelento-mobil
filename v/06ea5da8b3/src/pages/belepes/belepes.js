// src/pages/belepes/belepes.js – Belépés: fent kép, alatta a két mező; nyitott billentyűzetnél a kép összehúzódik, hogy a gomb is látsszon
import { el } from "../../shared/components/elemek.js";
import { vonalJel } from "../../shared/components/jel.js";

const LEVEL = "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3.500 7.500 12 13l8.500-5.500", LAKAT = "M7 10.500h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 10.500v-3a4 4 0 0 1 8 0v3";
const SZEM = "M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0", ATHUZVA = `${SZEM}M4 20 20 4`;

/** Nyitva van-e a képernyő-billentyűzet: a látható rész jóval alacsonyabb a lapnál (a böngésző eltűnő sávja legfeljebb ~100 képpont). */
export const billentyuzet = (lathato, teljes) => teljes - lathato > 150;

export function belepesLap({ uzenet, belep, kepernyo = window.visualViewport }) {
  const hiba = el("div.figy", { role: "alert", hidden: !uzenet }, uzenet);
  const email = el("input", { id: "email", type: "email", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true });
  const jelszo = el("input", { id: "jelszo", type: "password", autocomplete: "current-password", autocapitalize: "none", autocorrect: "off", spellcheck: "false", required: true });
  const gomb = el("button.fo", { type: "submit" }, "Belépés");
  const szem = el("button.szem", { type: "button", onmousedown: (e) => e.preventDefault(), onclick: () => mutat(jelszo.type === "password") });   // a mezőben marad a kurzor
  const rejt = () => { if (document.hidden) mutat(false); };       // appváltáskor ne maradjon olvasható
  function mutat(latszik) {
    document[latszik ? "addEventListener" : "removeEventListener"]("visibilitychange", rejt);
    jelszo.type = latszik ? "text" : "password";
    szem.setAttribute("aria-label", latszik ? "Jelszó elrejtése" : "Jelszó megmutatása");
    szem.replaceChildren(vonalJel(24, latszik ? ATHUZVA : SZEM));
  }
  mutat(false);
  const szol = (szoveg) => { hiba.textContent = szoveg; hiba.hidden = false; };
  const urlap = el("form.urlap", { novalidate: true, async onsubmit(e) {
    e.preventDefault();
    if (gomb.disabled) return;
    if (!email.value.trim()) { szol("Írd be az e-mail-címedet."); return email.focus(); }
    if (!jelszo.value) { szol("Írd be a jelszavadat."); return jelszo.focus(); }
    mutat(false);
    gomb.disabled = true; gomb.textContent = "Belépés…"; hiba.hidden = true;
    try { await belep(email.value, jelszo.value); } catch (h) {
      szol(h.kod ? h.message : "Váratlan hiba történt. Próbáld újra.");
      if (!h.kod) console.error(h);
      if (h.kod === "belepes") { jelszo.value = ""; jelszo.focus(); }
    } finally { gomb.disabled = false; gomb.textContent = "Belépés"; }
  } }, el("h2", {}, "Belépés"), hiba, el("label", { for: "email" }, "E-mail-cím"), el("div.mezo", {}, vonalJel(24, LEVEL), email),
  el("label", { for: "jelszo" }, "Jelszó"), el("div.mezo", {}, vonalJel(24, LAKAT), jelszo, szem), gomb,
  el("p", {}, "Ugyanaz a fiók, mint a gépi programban. Új fiókot vagy elfelejtett jelszót a rendszergazda intéz."));
  const lap = el("div.lap-belepes", {}, el("header.kep", {}, el("h1", {}, "Napi jelentő")), el("main.lapka", {}, urlap));
  // ⚠ A billentyűzet dönt, nem a fókusz: a jelszókezelő kitöltése is fókuszt ad, és a kép billentyűzet nélkül is eltűnt.
  // Visszanyíláskor várunk, hogy a gomb ne csússzon el az ujj alól.
  let ora = 0;
  const igazit = () => {
    if (lap.isConnected) voltLapon = true; else if (voltLapon) return kepernyo.removeEventListener("resize", igazit);
    clearTimeout(ora);
    if (billentyuzet(kepernyo.height * kepernyo.scale, document.documentElement.clientHeight)) lap.classList.add("ir");
    else ora = setTimeout(() => lap.classList.remove("ir"), 300);
  };
  let voltLapon = false;
  kepernyo?.addEventListener("resize", igazit);
  return lap;
}
