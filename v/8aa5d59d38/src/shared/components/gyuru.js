// src/shared/components/gyuru.js – készültség-gyűrű: közepén a százalék, körben piros ív
import { el } from "./elemek.js";

/** `{ elem, allit(kesz) }`; `kesz`: százalék, null: nincs mihez mérni vagy nem jött meg. Amíg nem állították be, „…”. */
export function gyuru() {
  const szazalek = el("span", {}, "…"), elem = el("span.gyuru", {}, szazalek);
  return { elem, allit(kesz, hianyzik = "Nincs költségvetés") {
    szazalek.textContent = kesz === null ? "—" : `${Math.round(kesz)}%`;
    elem.style.setProperty("--kesz", Math.max(0, Math.min(100, kesz ?? 0)));
    elem.setAttribute("role", "img");
    elem.setAttribute("aria-label", kesz === null ? hianyzik : `Készültség: ${Math.round(kesz)}%`);
  } };
}
