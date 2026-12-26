// src/pages/belepes/belepes.js – Belépés
import { el } from "../../shared/components/elemek.js";

export function belepesLap({ uzenet, belep }) {
  const hiba = el("div.figy", { role: "alert", hidden: !uzenet }, uzenet);
  const email = el("input", { id: "email", type: "email", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true });
  const jelszo = el("input", { id: "jelszo", type: "password", autocomplete: "current-password", required: true });
  const gomb = el("button.fo", { type: "submit" }, "Belépés");
  const szol = (szoveg) => { hiba.textContent = szoveg; hiba.hidden = false; };
  const urlap = el("form.urlap", { novalidate: true, async onsubmit(e) {
    e.preventDefault();
    if (gomb.disabled) return;
    if (!email.value.trim()) { szol("Írd be az e-mail-címedet."); return email.focus(); }
    if (!jelszo.value) { szol("Írd be a jelszavadat."); return jelszo.focus(); }
    gomb.disabled = true; gomb.textContent = "Belépés…"; hiba.hidden = true;
    try { await belep(email.value, jelszo.value); } catch (h) {
      szol(h.kod ? h.message : "Váratlan hiba történt. Próbáld újra.");
      if (!h.kod) console.error(h);
      if (h.kod === "belepes") { jelszo.value = ""; jelszo.focus(); }
    } finally { gomb.disabled = false; gomb.textContent = "Belépés"; }
  } }, hiba, el("label", { for: "email" }, "E-mail-cím"), email, el("label", { for: "jelszo" }, "Jelszó"), jelszo, gomb,
  el("p", {}, "Ugyanaz a fiók, mint a gépi programban. Új fiókot vagy elfelejtett jelszót a rendszergazda intéz."));
  return el("div.lap-belepes", {}, el("header.fejlec", {}, el("h1", {}, "Napi jelentő")), el("main.tartalom", {}, urlap));
}
