// src/pages/munkak/munkak.js – Munkák listája (készültség, vezetők, eredmény; költséghelyenként lenyitható), és a jóváhagyásra váró fiók üzenete
import { el } from "../../shared/components/elemek.js";
import { monogramKor } from "../../shared/components/monogram.js";
import { datumCim, szam } from "../../shared/nap/megjelenites.js";
import { csoportok } from "../../shared/nap/munka_lista.js";

const fejlec = (cim, alcim, kilep) => el("header.fejlec", {}, el("div", {}, el("h1", {}, cim), alcim && el("div.ki", {}, alcim)),
  el("button.kilep", { type: "button", onclick: kilep }, "Kilépés"));

/** A keresztnév csak kéttagú névnél egyértelmű (vezetéknév elöl); más névnél a teljes név áll. */
export function koszones(nev, ora) {
  const tagok = (nev ?? "").trim().split(/\s+/).filter(Boolean), kit = tagok.length === 2 && !/\.$/.test(tagok[0]) ? tagok[1] : tagok.join(" ");
  return `${ora >= 4 && ora < 10 ? "Jó reggelt" : ora >= 10 && ora < 18 ? "Jó napot" : "Jó estét"}${kit && !kit.includes("@") ? `, ${kit}` : ""}!`;
}

const LEZART = Symbol("lezárt munkák");
const nyitott = new Map();                            // költséghely → nyitva van-e; a hónapból visszatérve is így marad
/** Új belépéskor: a következő ember ne az előző nyitva hagyott sorait lássa. */
export const csoportokAlaphelyzet = () => nyitott.clear();

/** Egy vezető köre. A két kör sorrendje állandó, ezért a hiányzó vezető helye is megmarad. */
function vezeto(szerep, nev) {
  const kor = nev ? monogramKor(nev) : el("span.monogram.nincs", { role: "img" }, "–"), felirat = nev ? `${szerep}: ${nev}` : `Nincs ${szerep.toLowerCase()}`;
  kor.setAttribute("aria-label", felirat); kor.title = felirat;
  return kor;
}

const osszegIr = (hely, v) => { hely.textContent = v === null ? "—" : szam(v, 0); hely.className = `osszeg${v === null || Math.round(v) === 0 ? "" : v < 0 ? " rossz" : " jo"}`; };

/** Egy munka sora. `tolt(d)` írja bele a később érkező számokat; `null`: nem jöttek meg. */
function munkaSor(m, { legutobb, csoportban, nyit }) {
  const szazalek = el("span", {}, "…"), gyuru = el("span.gyuru", {}, szazalek), kik = el("span.kik", {}), osszeg = el("b.osszeg", {}, "…");
  const reszlet = [!csoportban && m.koltseghely, legutobb && "legutóbb megnyitva"].filter(Boolean).join(" · ");
  return {
    elem: el("button.munka", { type: "button", onclick: () => nyit(m.id) }, gyuru,
      el("span.kozep", {}, el("b", {}, m.megnevezes || "(névtelen)"), el("span.also", {}, kik, reszlet)),
      el("span.jobb", {}, osszeg, el("small", {}, "eredmény, Ft"))),
    tolt(d) {
      const kesz = d?.kesz ?? null;
      szazalek.textContent = kesz === null ? "—" : `${Math.round(kesz)}%`;
      gyuru.style.setProperty("--kesz", Math.max(0, Math.min(100, kesz ?? 0)));
      gyuru.setAttribute("role", "img");
      gyuru.setAttribute("aria-label", kesz !== null ? `Készültség: ${Math.round(kesz)}%` : d ? "Nincs költségvetés" : "A készültség nem érhető el");
      osszegIr(osszeg, d?.eredmeny ?? null);
      kik.replaceChildren(...(d ? [vezeto("Művezető", d.muvezeto), vezeto("Építésvezető", d.epitesvezeto)] : []));
    },
  };
}

/** Egy költséghely lenyitható sora, alatta a munkái. */
function csoportSor({ kulcs, munkak }, sorok, nyitva) {
  const osszeg = el("b.osszeg", {}, "…"), nyil = el("span.nyil", { "aria-hidden": "true" }, "›"), doboz = el("div", { hidden: !nyitva }, sorok.map((s) => s.elem));
  const fej = el("button.csoport", { type: "button", "aria-expanded": String(nyitva), onclick() {
    nyitva = !nyitva;
    nyitott.set(kulcs, nyitva);
    doboz.hidden = !nyitva;
    fej.setAttribute("aria-expanded", String(nyitva));
  } }, nyil, el("span.kozep", {}, el("b", {}, kulcs), el("span.also", {}, `${munkak.length} munka`)), el("span.jobb", {}, osszeg, el("small", {}, "eredmény, Ft")));
  return {
    elem: el("section.kartya", {}, fej, doboz),
    /** Hiányos összeget nem írunk ki: ha egy munka száma nem jött meg, a csoporté sem látszik. */
    tolt(szamok) { const d = munkak.map((m) => szamok?.get(m.id)); osszegIr(osszeg, d.every(Boolean) ? d.reduce((a, x) => a + x.eredmeny, 0) : null); },
  };
}

/** Egy lezárt munka: megnézhető és visszanyitható. */
function lezartSor(m, { nyit, visszanyit }) {
  const also = el("small", {}, m.koltseghely ?? ""), gomb = el("button.mas", { type: "button", "aria-label": `${m.megnevezes || "(névtelen)"} visszanyitása`, async onclick() {
    gomb.disabled = true; gomb.textContent = "Folyamatban…";
    try { await visszanyit(m); } finally { gomb.disabled = false; gomb.textContent = "Visszanyitás"; }
  } }, "Visszanyitás");
  return {
    elem: el("section.kartya.zart", {}, el("button.nev", { type: "button", onclick: () => nyit(m.id) }, el("b", {}, m.megnevezes || "(névtelen)"), also), gomb),
    tolt(d) { also.textContent = [m.koltseghely, d && `${szam(d.eredmeny, 0)} Ft`].filter(Boolean).join(" · "); },
  };
}

/** A lista azonnal látszik; a számok külön kérésben jönnek, és a visszaadott `szamok(Map | null)` írja be őket. */
export function munkakLap({ munkak, lezart = [], hir = null, nev, utolso, felbe = [], ma, nyit, visszanyit, napra, kilep, ora = new Date().getHours() }) {
  const nevek = new Map([...munkak, ...lezart].map((m) => [m.id, m.megnevezes || "(névtelen)"])), sorok = new Map(), fejek = [];
  const sor = (m, csoportban) => { const s = munkaSor(m, { csoportban, nyit, legutobb: m.id === utolso && munkak.length > 1 }); sorok.set(m.id, s); return s; };
  const kartyak = csoportok(munkak).map((cs) => {
    if (cs.kulcs === null) return el("section.kartya", {}, sor(cs.munkak[0], false).elem);
    const fej = csoportSor(cs, cs.munkak.map((m) => sor(m, true)), nyitott.get(cs.kulcs) ?? cs.munkak.some((m) => m.id === utolso));
    fejek.push(fej);
    return fej.elem;
  });
  const zartak = lezart.map((m) => { const s = lezartSor(m, { nyit, visszanyit: async (x) => { hiba.hidden = true; zartDoboz.inert = true; try { await visszanyit(x); } catch (h) { console.error(h); hiba.textContent = h.kod ? h.message : "Váratlan hiba történt. Próbáld újra."; hiba.hidden = false; hiba.scrollIntoView({ block: "nearest" }); } finally { zartDoboz.inert = false; } } }); sorok.set(m.id, s); return s; });
  const hiba = el("div.figy", { role: "alert", hidden: true }), zartDoboz = el("div", { hidden: !nyitott.get(LEZART) }, hiba, zartak.map((s) => s.elem));
  const zartFej = el("button.zartfej", { type: "button", "aria-expanded": String(Boolean(nyitott.get(LEZART))), onclick() {
    nyitott.set(LEZART, zartDoboz.hidden); zartDoboz.hidden = !zartDoboz.hidden; zartFej.setAttribute("aria-expanded", String(!zartDoboz.hidden));
  } }, el("span", {}, `Lezárt munkák (${lezart.length})`), el("span.nyil", { "aria-hidden": "true" }, "›"));
  const uzenet = el("div.figy", { role: "status", hidden: true }, "A készültség és az eredmény most nem érhető el. A munkák megnyithatók.");
  return {
    elem: el("div.lap-munkak.kepes", {}, fejlec(koszones(nev, ora), `${munkak.length} futó munka`, kilep), el("div.kep", {}), el("main.tartalom", {},
      felbe.filter((p) => nevek.has(p.munka)).map((p) => el("button.felbe", { type: "button", onclick: () => napra(p) },
        el("b", {}, `Nem mentett nap: ${datumCim(p.datum, ma)}`), el("span", {}, nevek.get(p.munka)))),
      hir && el(hir.rossz ? "div.figy" : "div.hir", { role: "status" }, hir.szoveg), uzenet, munkak.length ? kartyak : el("div.allapot", {}, "Nincs hozzád rendelt futó munka. Az építésvezető vagy a rendszergazda tud hozzáadni."), lezart.length > 0 && [zartFej, zartDoboz])),
    szamok(adat) {
      uzenet.hidden = Boolean(adat) || !munkak.length;
      for (const [id, s] of sorok) s.tolt(adat?.get(id) ?? null);
      for (const f of fejek) f.tolt(adat);
    },
  };
}

export function varoLap({ ujra, kilep }) {
  return el("div.lap-munkak", {}, fejlec("Munkák", "", kilep), el("main.tartalom", {}, el("div.allapot", {},
    el("b", {}, "A fiókod jóváhagyásra vár"), "A rendszergazda engedélyezése után látod a munkáidat.",
    el("button.fo", { type: "button", onclick: ujra }, "Megnézem újra"))));
}
