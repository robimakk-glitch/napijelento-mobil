// src/shared/nap/munka_lista.js
// A MUNKALISTA SZÁMAI ÉS CSOPORTJAI – a gépi `szerver_dashboard.munkak`, `logika.havi_osszesit` és `zarolap.csoportosit`
// MÁSOLATA. Ha ott változik a szabály, itt is kell. Fék: `tests/futtat.py` ugyanazt a gépi kóddal is kiszámolja.
// Szándékos eltérés: a telefon a futó és a lezárt munkákat külön csoportosítja, ezért egy aktív és egy lezárt munka itt nem ad csoportot.
import { rezsiTort } from "./osszegek.js";
import { datumSzoveg } from "./megjelenites.js";
import { nevSorrend } from "./szerkesztes.js";

const sz = (v) => Number(v ?? 0) || 0;

/** A `dashboard_osszesito` egy sora → { eredmeny, kesz, muvezeto, epitesvezeto }; `kesz` százalék, költségvetés nélkül null. */
export function munkaSzamai(r) {
  const rezsi = rezsiTort(r.rezsi_szazalek), kv = sz(r.koltsegvetes);
  let bevetel = 0, eredmeny = 0;
  for (const h of r.havi ?? []) {
    bevetel += sz(h.bev);
    eredmeny += sz(h.bev) - (sz(h.kolt) + sz(h.alv) + sz(h.bev) * rezsi);
  }
  return { eredmeny, kesz: kv > 0 ? ((sz(r.korabbi_ert) + bevetel) / kv) * 100 : null, muvezeto: r.muvezeto_nev || "", epitesvezeto: r.epitesvezeto_nev || "" };
}

/** Az első és az utolsó hónap, amiben könyveltek, és az utolsó beírt nap. */
export function munkaIdeje(r) {
  const ho = (r.havi ?? []).map((h) => h.ho).filter(Boolean).sort();
  return { tol: ho[0] ?? null, ig: ho.at(-1) ?? null, utolsoNap: r.utolso_nap ?? null };
}

/** „109WMDJ”, „109  wmdj” → „109 WMDJ”. A betűcserét nem hidalja át: a WMAK és a WMKA két költséghely is lehet. */
export function koltseghelyKulcs(kh) {
  const s = String(kh ?? "").toUpperCase().trim().split(/\s+/).join(" ");
  const kod = /^(\d+) ?(\p{L}+)$/u.exec(s);
  return kod ? `${kod[1]} ${kod[2]}` : s;
}

/** [{ kulcs, munkak }]: lenyitható sor az a költséghely, ahol legalább két munka van; utánuk az egyedüliek (`kulcs: null`). */
export function csoportok(munkak) {
  const szerint = new Map();
  for (const m of munkak) { const k = koltseghelyKulcs(m.koltseghely); szerint.set(k, [...(szerint.get(k) ?? []), m]); }
  const nelkul = szerint.get("") ?? [];
  szerint.delete("");
  const rend = [...szerint].sort(([a], [b]) => nevSorrend(a, b));
  return [...rend.filter(([, m]) => m.length > 1).map(([kulcs, m]) => ({ kulcs, munkak: m })),
    ...[...rend.filter(([, m]) => m.length === 1).map(([, m]) => m[0]), ...nelkul].map((m) => ({ kulcs: null, munkak: [m] }))];
}

/** Lezárt munkák költséghelyenként, a legutóbb lezárt elöl, a végén egy csoportban (`kulcs: null`) azok, amelyeknek nincs párjuk: [{ kulcs, sorok: [{ munka, nap, becsult, szamok }], eredmeny }].
    `nap`: a lezárás napja (sql/41); ahol nincs meg, az utolsó beírt nap (`becsult`). Hiányos összeg helyett az `eredmeny` null. */
export function lezartCsoportok(lezart, szamok) {
  const szerint = new Map(), ujabb = (a, b) => (b.nap ?? "").localeCompare(a.nap ?? "");
  for (const munka of lezart) {
    const adat = szamok?.get(munka.id) ?? null, nap = munka.lezarva ? datumSzoveg(new Date(munka.lezarva)) : adat?.utolsoNap ?? null, k = koltseghelyKulcs(munka.koltseghely);
    szerint.set(k, [...(szerint.get(k) ?? []), { munka, nap, becsult: !munka.lezarva && Boolean(nap), szamok: adat }]);
  }
  const egyedi = [];
  for (const [k, sorok] of szerint) if (k === "" || sorok.length === 1) { egyedi.push(...sorok); szerint.delete(k); }
  return [...szerint, ...(egyedi.length ? [[null, egyedi]] : [])].map(([kulcs, sorok]) => ({ kulcs, sorok: sorok.sort((a, b) => ujabb(a, b) || nevSorrend(a.munka.megnevezes ?? "", b.munka.megnevezes ?? "")),
    eredmeny: sorok.every((s) => s.szamok) ? sorok.reduce((o, s) => o + s.szamok.eredmeny, 0) : null }))
    .sort((a, b) => (a.kulcs === null) - (b.kulcs === null) || ujabb(a.sorok[0], b.sorok[0]) || nevSorrend(a.kulcs, b.kulcs));
}
