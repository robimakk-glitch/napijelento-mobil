// src/shared/services/munkak.js
// A belépett ember profilja és munkái. Hogy ki mit láthat, azt a szerver (RLS) dönti el.
import { munkaSzamai } from "../nap/munka_lista.js";
import { lapozva } from "./nap_szerver.js";

export async function profilOlvas(kapcsolat) {
  const [p] = await kapcsolat.get(`profil?id=eq.${encodeURIComponent(kapcsolat.ki())}&select=id,nev,aktiv`);
  return p ?? null;
}

/** Az aktív munkák név szerint; a legutóbb megnyitott (`utolso`) elöl. */
export async function munkakOlvas(kapcsolat, utolso = null) {
  const sorok = await lapozva(kapcsolat, "munka?allapot=eq.aktiv&select=id,megnevezes,koltseghely");
  return sorok.sort((a, b) => (b.id === utolso) - (a.id === utolso) || (a.megnevezes ?? "").localeCompare(b.megnevezes ?? "", "hu"));
}

/** Map(munka → készültség, eredmény, vezetők). A gépi munkalista kérése: a szerver csak a jogosult munkákat adja. */
export async function munkaSzamokOlvas(kapcsolat) {
  const sorok = await kapcsolat.rpc("dashboard_osszesito?select=id,muvezeto_nev,epitesvezeto_nev,rezsi_szazalek,koltsegvetes,korabbi_ert,havi", {});
  return new Map(sorok.map((r) => [r.id, munkaSzamai(r)]));
}
