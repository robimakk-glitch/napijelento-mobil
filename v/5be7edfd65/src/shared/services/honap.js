// src/shared/services/honap.js – egy hónap napjainak olvasása
import { honapEltol } from "../nap/honap.js";
import { kikOlvas } from "./ki.js";
import { lapozva, munkaOlvas, tetelekOlvas } from "./nap_szerver.js";

/** `elso`, `utolso`: a munka első és utolsó rögzített napja, vagy null. */
export async function honapOlvas(kapcsolat, munka, honap) {
  const m = `munka_id=eq.${encodeURIComponent(munka)}`, ho = `${m}&datum=gte.${honap}-01&datum=lt.${honapEltol(honap, 1)}-01`;
  const szelso = (irany) => kapcsolat.get(`nap?${m}&torolve=is.null&select=datum&order=datum.${irany}&limit=1`);
  const [munkaSor, { tetelek: osszesTetel }, tetelek, koltsegek, [elso], [utolso], kik] = await Promise.all([
    munkaOlvas(kapcsolat, munka), tetelekOlvas(kapcsolat, munka),
    lapozva(kapcsolat, `napi_tetel?${ho}&select=datum,tetel_id,mennyiseg,egysegar`),
    lapozva(kapcsolat, `napi_koltseg?${ho}&select=datum,kategoria_id,ertek`),
    szelso("asc"), szelso("desc"), kikOlvas(kapcsolat, ho)]);
  return { munka: munkaSor, osszesTetel, tetelek, koltsegek, elso: elso?.datum ?? null, utolso: utolso?.datum ?? null, kik };
}
