// src/pages/nap/szuro.js – a szűrő gombja a kereső mellett, és az alul nyíló lista
import { el } from "../../shared/components/elemek.js";
import { SZUROK, szuroDb } from "../../shared/nap/szuro.js";

const NS = "http://www.w3.org/2000/svg";
/** A gépi állapotjelek: színtől függetlenül is megkülönböztethetők. */
const JELEK = {
  beirt: [["path", { class: "tolto", d: "M2 14l1-4 8-8 3 3-8 8z" }]],
  foly: [["circle", { class: "vonal", cx: 8, cy: 8, r: 6.5 }], ["path", { class: "tolto", d: "M8 3.5a4.5 4.5 0 0 1 0 9z" }]],
  nem: [["circle", { class: "vonal", cx: 8, cy: 8, r: 6.5 }]],
  kesz: [["circle", { class: "tolto", cx: 8, cy: 8, r: 8 }], ["path", { class: "feher", d: "M4.5 8.3l2.4 2.4 4.6-5" }]],
  tul: [["path", { class: "tolto", d: "M8 1l8 14H0z" }], ["path", { class: "feher", d: "M8 6v4M8 12v1" }]],
  mind: [["path", { class: "vonal", d: "M1 3h14M1 8h14M1 13h14" }]],
};
function jel(kulcs) {
  const uj = (nev, tul) => { const e = document.createElementNS(NS, nev); for (const [k, v] of Object.entries(tul)) e.setAttribute(k, v); return e; };
  const s = uj("svg", { class: `jel ${kulcs}`, viewBox: "0 0 16 16", "aria-hidden": "true" });
  s.append(...JELEK[kulcs].map(([nev, tul]) => uj(nev, tul)));
  return s;
}

/** `keres()`: épp keresnek-e; olyankor a találatok a teljes költségvetésből jönnek, a gomb nem mutat szűrőt. */
export function szuroGomb(c, koltsegvetes, keres, valaszt) {
  const nyil = el("i", { "aria-hidden": "true" }, "▾"), felirat = el("span"), gomb = el("button.szuro", { type: "button", "aria-haspopup": "dialog", onclick: nyit }, felirat, nyil);
  const szamKi = (db, k) => (db[k] === null ? "" : String(db[k]));
  const rajzol = () => {
    const nev = SZUROK.find(([k]) => k === c.szuro)[1], db = szamKi(szuroDb(c, koltsegvetes), c.szuro);
    felirat.textContent = keres() ? "Szűrő" : [nev, db].filter(Boolean).join(" · ");
    gomb.setAttribute("aria-label", `Szűrő: ${keres() ? "keresés közben a teljes költségvetés" : felirat.textContent}`);
  };
  function nyit() {
    const sorok = SZUROK.map(([k, nev]) => ({ k, db: el("b"), gomb: el("button", { type: "button", "aria-pressed": String(k === c.szuro && !keres()), onclick: () => { lap.close(); valaszt(k); } }, jel(k), el("span", {}, nev)) }));
    const uzenet = el("div.ures"), frissit = () => {   // az állapotok a nyitott lista alatt is megérkezhetnek
      const db = szuroDb(c, koltsegvetes);
      for (const s of sorok) { s.gomb.disabled = db[s.k] === null; s.db.textContent = szamKi(db, s.k); }
      uzenet.hidden = c.elozmeny instanceof Map;
      uzenet.textContent = c.elozmeny === null ? "Az állapotok még töltődnek." : "Az állapotok most nem elérhetők, mert nem jöttek meg a többi nap adatai.";
    };
    sorok.forEach((s) => s.gomb.append(s.db)); frissit();
    const lap = el("dialog.lapka.szurolap", { "aria-label": "Szűrő" }, el("h2", {}, "Mit mutasson?"),
      el("div.lapka-test", {}, sorok.map((s) => s.gomb)), uzenet,
      el("button.mas", { type: "button", onclick: () => lap.close() }, "Mégse"));
    lap.addEventListener("click", (e) => { if (e.target === lap && e.clientY < lap.getBoundingClientRect().top) lap.close(); });   // koppintás a lap fölé
    lap.addEventListener("close", () => { lap.remove(); gomb.focus({ preventScroll: true }); });
    c.gyoker.append(lap); lap.showModal(); c.figyel(lap, frissit);
  }
  rajzol(); c.figyel(gomb, rajzol);
  return { gomb, rajzol };
}
