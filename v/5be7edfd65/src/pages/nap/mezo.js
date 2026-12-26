// src/pages/nap/mezo.js – a beíró sor: név, alatta apró sor, jobbra a számmező és az egysége
import { el } from "../../shared/components/elemek.js";
import { szam } from "../../shared/nap/megjelenites.js";
import { szamBe } from "../../shared/nap/szerkesztes.js";

/** `ertek()`: a nap mostani száma, `ir(szám)`: beírja. Elírásnál a mező piros, és az `ir` NaN-t kap (mentés előtt szólunk). */
export function szamMezo(c, { ertek, ir, nev }) {
  const m = el("input.szam", { type: "text", inputmode: "decimal", enterkeyhint: "done", autocomplete: "off", placeholder: "0", "aria-label": nev });
  const hibas = (h) => { m.classList.toggle("hibas", h); m.setAttribute("aria-invalid", String(h)); };
  const kiir = () => {
    const v = ertek() ?? 0, rossz = Number.isNaN(v);
    if (!rossz) m.value = v ? szam(v) : ""; else if (!m.value) m.value = "?";     // piszkozatból jött elírás
    hibas(rossz);
  };
  m.addEventListener("focus", () => m.select());
  m.addEventListener("input", () => { const v = szamBe(m.value); hibas(Number.isNaN(v)); ir(v); c.valtozas(); });
  m.addEventListener("blur", kiir);
  m.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); m.blur(); } });
  c.figyel(m, () => { if (document.activeElement !== m) kiir(); });
  kiir();
  return m;
}

/** `alatta()`: az apró sor szövege, minden változáskor újraszámolva. */
export function beiroSor(c, { nev, alatta, egyseg, ...mezo }) {
  const apro = el("small", {}, alatta());
  c.figyel(apro, () => { apro.textContent = alatta(); });
  return el("div.sor", {}, el("div.nev", {}, nev || "(névtelen)", apro), szamMezo(c, { nev: [nev || "névtelen", egyseg].filter(Boolean).join(", "), ...mezo }), el("span.egyseg", {}, egyseg));
}

export const pontok = (...reszek) => reszek.filter(Boolean).join(" · ");
export const sima = (x) => String(x ?? "").toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
/** Minden beírt szó szerepel-e valahol a szövegben, ékezet nélkül. */
export const talal = (keresett, szoveg) => { const s = sima(szoveg); return sima(keresett).split(/\s+/).every((x) => s.includes(x)); };
export const nincs = () => el("div.ures", {}, "Nincs beírva semmi.");
