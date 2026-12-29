// src/shared/nap/megjelenites.js
// NEVEK, SZÁMOK, DÁTUMOK és a költségvetés rendje, ahogy a gépi program mutatja (kategoriak.py, szamok.py, kv_kozos.py).

export const KATEGORIAK = ["Alkalmazotti bér", "Fizikai bér", "Saját gép", "Bérgép", "Logisztika", "Saját jármű",
  "Idegen fuvar", "Idegen szolg.", "Aszfalt", "Beton", "Egyéb építőanyag", "Egyéb"];

const ezres = (s) => s.replace(/\B(?=(\d{3})+$)/g, "\u00a0");
/** Szám legfeljebb `tizedes` jegyre, ezres tagolással. A böngésző magyar formázója a négyjegyűt nem tagolja. */
export function szam(v, tizedes = 3) {
  const [e, t = ""] = Math.abs(v ?? 0).toFixed(tizedes).split(".");
  const vege = t.replace(/0+$/, "");
  return (v < 0 && (Number(e) || vege) ? "-" : "") + ezres(e) + (vege && `,${vege}`);
}
export const ft = (v) => `${szam(v, 0)}\u00a0Ft`;
/** Egységár: kerekítés nélkül (gépi `ar_ft`). */
export const arFt = (v) => `${szam(v, 6)}\u00a0Ft`;

const tszReszek = (t) => String(t ?? "").split(/[.\-/]/).map((p) => p.trim()).map((p) => (/^\d+$/.test(p) ? Number(p) : p));
/** Tételszám természetes rendje: az 1.10 az 1.2 UTÁN jön. */
export function tetelszamSorrend(a, b) {
  const x = tszReszek(a), y = tszReszek(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] === y[i]) continue;
    if (typeof x[i] !== typeof y[i]) return typeof x[i] === "number" ? -1 : 1;
    return x[i] < y[i] ? -1 : 1;
  }
  return x.length - y.length;
}

const tisztit = (nev) => nev.replace(/^\s*\d+[.\-\s]+/, "").trim() || nev;
/** A tárolt „Rész – Szekció" → [rész | null, szekció | ""] (gépi `szekcio_bont`). */
export function szekcioBont(szekcio) {
  const [bal, ...jobb] = String(szekcio ?? "").split(" – ");
  const resz = jobb.length ? bal.trim() : null, szek = jobb.length ? jobb.join(" – ").trim() : bal.trim();
  return jobb.length && !szek ? [null, resz] : [resz, szek];
}
/** `[rész-cím, szekció-cím]` számozással; ami nincs, az null. */
export function szekcioFejlec(szekcio, tetelszam) {
  const [resz, szek] = szekcioBont(szekcio);
  const szamok = String(tetelszam ?? "").split(".").filter(Boolean);
  const elol = szamok.length > 1 ? szamok.slice(0, -1).join(".") : szamok[0] ?? "";
  return [resz ? (szamok[0] ? `${szamok[0]}. ` : "") + tisztit(resz) : null,
    szek ? (elol ? `${elol} ` : "") + tisztit(szek) : null];
}

/** A költségvetés szakaszai a tételszámok rendjében: [{ cim, resz, tetelek }]. */
export function szakaszok(koltsegvetes) {
  const ki = [];
  let elozo;
  for (const t of [...koltsegvetes].sort((a, b) => tetelszamSorrend(a.tetelszam, b.tetelszam))) {
    if (!ki.length || t.szekcio !== elozo) {
      const [resz, szek] = szekcioFejlec(t.szekcio, t.tetelszam);
      ki.push({ resz, cim: szek ?? "(egyéb)", tetelek: [] });
      elozo = t.szekcio;
    }
    ki.at(-1).tetelek.push(t);
  }
  return ki;
}

/** A dátum mindig `ÉÉÉÉ-HH-NN` szöveg, helyi idő szerint (a `toISOString` éjfél után az előző napot adná). */
export const datumSzoveg = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const datumbol = (s) => { const [e, h, n] = s.split("-").map(Number); return new Date(e, h - 1, n, 12); };
export const jo = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "") && datumSzoveg(datumbol(s)) === s;
export const eltol = (s, nap) => { const d = datumbol(s); d.setDate(d.getDate() + nap); return datumSzoveg(d); };
/** „2026-12-18” → ["dec. 18.", "2026"] */
export const datumReszek = (s) => [datumbol(s).toLocaleDateString("hu-HU", { month: "short", day: "numeric" }), s.slice(0, 4)];
/** Két hónap („ÉÉÉÉ-HH”) között: „2026. ápr. – dec.”, „2025. nov. – 2026. márc.”, „2026. okt.” */
export function idoszak(tol, ig) {
  const ho = (s) => datumbol(`${s}-01`).toLocaleDateString("hu-HU", { month: "short" }), ev = (s) => s.slice(0, 4);
  return `${ev(tol)}. ${ho(tol)}${tol === ig ? "" : ` – ${ev(ig) === ev(tol) ? "" : `${ev(ig)}. `}${ho(ig)}`}`;
}
export function datumCim(s, ma) {
  const d = datumbol(s);
  const nev = d.toLocaleDateString("hu-HU", { ...(s.slice(0, 4) !== ma.slice(0, 4) && { year: "numeric" }), month: "short", day: "numeric", weekday: "long" });
  return s === ma ? `Ma, ${nev}` : nev;
}
