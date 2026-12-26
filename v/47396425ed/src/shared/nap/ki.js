// src/shared/nap/ki.js
// KI ÍRTA BE A NAPOT: monogram és szín, a gépi `ui_napi_megjegyzes` párja (`monogram`, `avatar_szin`, `nap_kik`).

/** A régi „Nagy Béla (Kis János h.)” alakból csak az első név számít. */
const alap = (nev) => String(nev ?? "").split(" (")[0].trim();
export function monogram(nev) {
  return alap(nev).split(/\s+/).filter(Boolean).slice(0, 2).map((r) => [...r][0]).join("").toUpperCase();
}

/** A gépi paletta sötétebb párja, ugyanabban a sorrendben: a gépi színek némelyikén a fehér betű telefonon nem olvasható. */
export const SZINEK = ["#BE185D", "#B91C1C", "#7C3AED", "#047857", "#0E7490", "#2563EB", "#B45309", "#9D174D", "#5B21B6", "#065F46", "#0369A1", "#92400E"];
export const szinIndex = (nev) => [...alap(nev)].reduce((a, b) => a + b.codePointAt(0), 0) % SZINEK.length;
export const avatarSzin = (nev) => (alap(nev) ? SZINEK[szinIndex(nev)] : "#4B5563");

/** Map(dátum → nevek), a napló sorrendjében; `fejlecek`: a napok utolsó módosítója (a napló előtti napokhoz csak ez van). */
export function napKik(naplo, fejlecek) {
  const ki = new Map(), be = (datum, nev) => { if (nev?.trim()) ki.set(datum, (ki.get(datum) ?? new Set()).add(nev)); };
  for (const r of [...naplo].sort((a, b) => Date.parse(a.idopont) - Date.parse(b.idopont))) be(r.datum, r.ki_nev);
  for (const r of fejlecek) be(r.datum, r.modositotta_nev);
  return new Map([...ki].map(([d, nevek]) => [d, [...nevek]]));
}
