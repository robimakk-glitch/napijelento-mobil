// src/shared/components/elemek.js
// Közös építőelemek. Adat csak szövegként kerül a lapra (`textContent`), sosem HTML-ként.

/** `el("button.fo", { onclick }, "Szöveg", masikElem)` – a hamis gyerek kimarad. */
export function el(leiras, tulajdonsagok = {}, ...gyerekek) {
  const [cimke, ...osztalyok] = leiras.split(".");
  const e = document.createElement(cimke);
  if (osztalyok.length) e.className = osztalyok.join(" ");
  for (const [k, v] of Object.entries(tulajdonsagok)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...gyerekek.flat().filter((g) => g != null && g !== false && g !== ""));
  return e;
}

export const toltes = (szoveg = "Betöltés…") => el("div.allapot", { role: "status" }, szoveg);

/** Hibaüzenet kóddal és újrapróbálással; a részlet a böngésző naplójába megy. */
export function hibaLap(hiba, ujra) {
  const kod = new Date().toISOString().replace(/\D/g, "").slice(0, 14).replace(/^(.{8})/, "$1-");
  console.error(kod, hiba);
  const ismert = hiba?.kod || hiba?.magyar;
  return el("div.allapot", { role: "alert" }, el("b", {}, ismert ? hiba.message : "Váratlan hiba történt. Próbáld újra."),
    el("small", {}, `Hibakód: ${kod}`), el("button.fo", { type: "button", onclick: ujra }, "Újrapróbálom"));
}

/** Lenyitható sáv. `tartalom()` csak nyitáskor épül fel, így a 600 tételes költségvetés is gyorsan nyílik. */
export function sav(cim, ertek, tartalom, nyitva, valt) {
  const doboz = el("div", { hidden: !nyitva }), nyil = el("i", { "aria-hidden": "true" }, nyitva ? "▴" : "▾");
  if (nyitva) doboz.append(...tartalom());
  const gomb = el("button.sav", { type: "button", "aria-expanded": String(nyitva), onclick() {
    nyitva = !nyitva;
    doboz.replaceChildren(...(nyitva ? tartalom() : []));
    doboz.hidden = !nyitva;
    nyil.textContent = nyitva ? "▴" : "▾";
    gomb.setAttribute("aria-expanded", String(nyitva));
    valt(nyitva);
  } }, el("span", {}, cim), el("span.sav-ertek", {}, el("b", {}, ertek), nyil));
  return el("section.kartya", {}, gomb, doboz);
}
