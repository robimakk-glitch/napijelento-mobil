// src/shared/services/ki.js – ki írta be: a napló és a napok fejléce
import { napKik } from "../nap/ki.js";
import { lapozva } from "./nap_szerver.js";

const TURELEM = 1500;                                // ms: a lap ennél tovább nem vár a nevekre

/** `szuro`: munka és dátum(ok). A név csak tájékoztatás: ha nem vagy későn jön meg, a lap nélküle nyílik meg, ezért sosem dob. */
export const kikOlvas = (kapcsolat, szuro, turelem = TURELEM) =>
  Promise.race([olvas(kapcsolat, szuro), new Promise((kesz) => setTimeout(() => kesz(new Map()), turelem))]);

async function olvas(kapcsolat, szuro) {
  try {
    const [naplo, fejlecek] = await Promise.all([lapozva(kapcsolat, `nap_naplo?${szuro}&select=datum,idopont,ki_nev`),
      kapcsolat.get(`nap?${szuro}&torolve=is.null&select=datum,modositotta_nev`)]);
    return napKik(naplo, fejlecek);
  } catch (hiba) { console.error(hiba); return new Map(); }
}
