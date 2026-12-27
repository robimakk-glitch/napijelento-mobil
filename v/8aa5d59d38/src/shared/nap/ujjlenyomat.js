// src/shared/nap/ujjlenyomat.js
// A NAP UJJLENYOMATA – a gépi `supabase_szinkron.ujjlenyomat` párja. A szerver csak tárolja, a gépek ebből látják,
// változott-e a nap: ha itt EGY karakter eltér, a szinkron hamis eltérést jelez. Ezért a Python `json.dumps`
// szövegét kell bájtra előállítani (`2.0`, `1e-05`, `", "` elválasztó, kódpont szerinti sorrend).
// Fék: `tests/futtat.py` – az elvárt értéket a gépi kód adja, nem kézzel írt minta.

/** Szám → ahogy a Python `repr(float)` írja: egésznél is van `.0`, és máshol vált kitevős alakra. */
export function pythonSzam(v) {
  if (!Number.isFinite(v)) throw new Error("Nem véges szám a napban.");
  if (v === 0) return Object.is(v, -0) ? "-0.0" : "0.0";
  const [mantissza, kit] = v.toExponential().split("e");
  const kitevo = Number(kit);
  if (kitevo < -4 || kitevo >= 16) {
    const jel = kitevo < 0 ? "-" : "+";
    return `${mantissza}e${jel}${String(Math.abs(kitevo)).padStart(2, "0")}`;
  }
  if (kitevo < 0) {                                  // a JS 1e-6-ig írja ki tizedesben, itt −4-ig kell
    const elojel = v < 0 ? "-" : "";
    return `${elojel}0.${"0".repeat(-kitevo - 1)}${mantissza.replace(/[-.]/g, "")}`;
  }
  const s = String(v);
  return s.includes(".") ? s : `${s}.0`;
}

const szam = (v) => (v === null || v === undefined || v === "" ? "null" : pythonSzam(Number(v)));
const egesz = (v) => (v === null || v === undefined || v === "" ? "null" : String(Math.trunc(Number(v))));
const szoveg = (v) => (v === null || v === undefined ? "null" : JSON.stringify(String(v)));
const lista = (elemek) => `[${elemek.join(", ")}]`;

/** Kódpont szerinti sorrend. A JS alap-rendezése UTF-16 szerinti, ami emojinál mást ad, mint a Python. */
export function kodpontSorrend(a, b) {
  const x = Array.from(a), y = Array.from(b);
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i++) {
    const d = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (d) return d;
  }
  return x.length - y.length;
}

/**
 * A nap a gépi program JSON-szövegeként. `nap`: { tetelek, koltsegek, brigad } a szerver mezőneveivel.
 * `nevek`: Map tétel-uuid → [tételszám, megnevezés]. A tétel a NEVÉVEL számít bele, nem az uuid-vel.
 */
export function napSzoveg(nap, nevek) {
  const rendezve = (sorok) => lista(sorok.sort(kodpontSorrend));
  const tetel = nap.tetelek.map((r) => {
    const nev = nevek.get(r.tetel_id);
    return lista([nev ? lista(nev.map(szoveg)) : "null", szam(r.mennyiseg), szam(r.egysegar)]);
  });
  const koltseg = nap.koltsegek.map((r) => lista([
    egesz(r.kategoria_id), szoveg(r.megnevezes), szam(r.mennyiseg), szam(r.egysegar), szam(r.ertek), szoveg(r.egyseg)]));
  const brigad = nap.brigad.map((r) => lista([
    szoveg(r.egyseg), szoveg(r.nev), egesz(r.kategoria_id), szoveg(r.megnevezes), szam(r.ora)]));
  return `{"brigad": ${rendezve(brigad)}, "koltseg": ${rendezve(koltseg)}, "tetel": ${rendezve(tetel)}}`;
}

export const uresNap = (nap) => !nap.tetelek.length && !nap.koltsegek.length && !nap.brigad.length;

/** A nap SHA-256 ujjlenyomata; ÜRES napra `null`, ahogy a gépen. Csak https-en vagy localhoston fut. */
export async function ujjlenyomat(nap, nevek) {
  if (uresNap(nap)) return null;
  const bajtok = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(napSzoveg(nap, nevek)));
  return Array.from(new Uint8Array(bajtok), (b) => b.toString(16).padStart(2, "0")).join("");
}
