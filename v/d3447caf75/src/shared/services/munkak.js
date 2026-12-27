// src/shared/services/munkak.js
// A belépett ember profilja és munkái. Hogy ki mit láthat, azt a szerver (RLS) dönti el.
import { munkaIdeje, munkaSzamai } from "../nap/munka_lista.js";
import { SzerverHiba } from "./kapcsolat.js";
import { lapozva } from "./nap_szerver.js";

export async function profilOlvas(kapcsolat) {
  const [p] = await kapcsolat.get(`profil?id=eq.${encodeURIComponent(kapcsolat.ki())}&select=id,nev,aktiv`);
  return p ?? null;
}

/** { futo, lezart } név szerint; a futóknál a legutóbb megnyitott (`utolso`) elöl. */
export async function munkakOlvas(kapcsolat, utolso = null) {
  // `*`: a `lezarva` oszlop csak az sql/41 után van meg; név szerint kérve addig az egész lista hibára futna
  const sorok = await lapozva(kapcsolat, "munka?select=*");
  const nev = (a, b) => (a.megnevezes ?? "").localeCompare(b.megnevezes ?? "", "hu");
  return { futo: sorok.filter((m) => m.allapot !== "lezart").sort((a, b) => (b.id === utolso) - (a.id === utolso) || nev(a, b)), lezart: sorok.filter((m) => m.allapot === "lezart").sort(nev) };
}

/** Lezárás ("lezart") vagy visszanyitás ("aktiv"), a gépi `szerver_munka.allapot_ir` párja. Megismételve sem árt. */
export async function munkaAllapotIr(kapcsolat, munka, allapot) {
  const sorok = await kapcsolat.modosit(`munka?id=eq.${encodeURIComponent(munka)}&select=id,allapot`, { allapot });
  if (sorok?.[0]?.allapot !== allapot) throw new SzerverHiba("nincs_jog", "A munka állapota nem változott meg: törölték, vagy már nincs hozzá jogod.");
}

/** Map(munka → készültség, eredmény, vezetők). A gépi munkalista kérése: a szerver csak a jogosult munkákat adja. */
export async function munkaSzamokOlvas(kapcsolat) {
  const sorok = await kapcsolat.rpc("dashboard_osszesito?select=id,utolso_nap,muvezeto_nev,epitesvezeto_nev,rezsi_szazalek,koltsegvetes,korabbi_ert,havi", {});
  return new Map(sorok.map((r) => [r.id, { ...munkaSzamai(r), ...munkaIdeje(r) }]));
}
