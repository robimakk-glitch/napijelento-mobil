// src/shared/services/frissites.js
// ÖNFRISSÍTÉS: a telefon percekig a megjegyzett régi oldalt nyitja meg, ezért az app maga kérdezi meg a tárhelyet. A változat jele
// a kiadás ideje az index.html-ben (`tools/kiadas.py` írja bele; fejlesztés közben üres). Csak ÚJABBRA vált: egy lemaradt
// kiszolgáló régi oldala ne vigye vissza.
const KOZ = 30 * 1000, ISMET = 5 * 60 * 1000, INDUL = 10 * 1000, TAR = "napi.valtas";

export const valtozat = (html) => Number(/<meta name="valtozat" content="(\d{14})">/.exec(html)?.[1] ?? 0);

// A `megy` címe mindig egyedi: ugyanarra a `#`-es címre a böngésző nem töltene újra.
/**
 * `szabad()`: igaz, ha most nem zavar az átváltás (nincs félbehagyott beírás). Vissza: { keres, valt }.
 * `keres()` megnézi, van-e újabb, és ha lehet, átvált; `valt()` igaz, ha a korábban talált újabbra most átváltott.
 */
export function frissitesNyit({ szabad, sajat = valtozat(document.head.innerHTML), hiv = (...a) => fetch(...a), tar = sessionStorage, most = () => Date.now(), var_ = () => new Promise((k) => setTimeout(k, 500)),
  megy = (v) => location.replace(`${location.pathname}?v=${v}-${Date.now()}${location.hash}`) }) {
  let ujabb = 0, utolso = -Infinity, indult = -Infinity;
  function valt() {
    if (most() - indult < INDUL) return true;        // már úton van: a régi lap ne kezdjen új kérésbe
    if (!ujabb || !szabad()) return false;
    // ha az átváltás után is a régi oldal jött, ne töltse újra magát körbe-körbe
    try {
      const [v, mikor] = (tar.getItem(TAR) ?? "").split("|").map(Number);
      if (v === ujabb && most() - mikor < ISMET) return false;
      tar.setItem(TAR, `${ujabb}|${most()}`);
    } catch { return false; }
    indult = most();
    megy(ujabb);
    return true;
  }
  return {
    valt,
    async keres() {
      if (!sajat || most() - utolso < KOZ) return valt();
      utolso = most();
      try {
        const v = await hiv(`${location.pathname}?f=${most()}`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
        const talalt = v.ok ? valtozat(await v.text()) : 0;
        if (talalt > sajat) ujabb = Math.max(ujabb, talalt);
      } catch { /* net nélkül marad a mostani; a következő előtérbe kerüléskor újra megnézi */ }
      // induláskor épp tölt a lap: megvárjuk, de csak pár másodpercig, hogy később ne használat közben váltson
      for (let i = 0; ujabb && i < 20; i++) { if (valt()) return true; await var_(); }
      return valt();
    },
  };
}
