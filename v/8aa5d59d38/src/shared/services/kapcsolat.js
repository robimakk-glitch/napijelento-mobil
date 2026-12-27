// src/shared/services/kapcsolat.js
// BELÉPÉS ÉS SZERVERHÍVÁS – a gépi `supabase_kliens.py` párja. Minden hiba `SzerverHiba`, magyar mondattal és kóddal.
// ⚠ A frissítő jegy EGYSZER használható: egyszerre csak egy beváltás futhat, több lapon is (`navigator.locks`),
// és beváltás előtt újra kell olvasni a tárat, mert egy másik lap már kicserélhette.

const TAR = "napi.munkamenet", IDO = 20000;

export class SzerverHiba extends Error {
  /** `kod`: nincs_net | lejart | belepes | nincs_jog | szerver; `reszlet`: a szerver saját hibakódja, ha volt */
  constructor(kod, uzenet, reszlet = null) { super(uzenet); this.kod = kod; this.reszlet = reszlet; }
}
const NINCS_NET = "Nem érem el a szervert. Nézd meg, van-e internet, és próbáld újra.";
/** Csak ezek jelentik, hogy a munkamenet tényleg véget ért; más elutasítás jöhet egy közbeeső hálózati eszköztől is. */
const VEGE = ["validation_failed", "refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired", "user_banned"];
const LEJART = "Lejárt a bejelentkezésed. Lépj be újra.";

/**
 * PRÓBAÜZEM ZÁRJA: ha a `konfig.json` felsorol munkákat, az app csak azokat olvashatja és írhatja, akármihez van joga a
 * belépett embernek. Minden adatkérés itt megy át; amiről nem látszik, melyik munkáé, az nem mehet el.
 */
export function zart(ut, munkak, torzs = null) {
  const tilos = () => { throw new SzerverHiba("nincs_jog", "Ez az app most csak a teszt munkához használható."); };
  if (ut.startsWith("rpc/")) return munkak.includes(torzs?.p_munka) ? ut : tilos();
  if (torzs) return munkak.includes(torzs.munka_id) ? ut : tilos();    // új sor: a munkája a törzsben áll
  const [tabla, kerdes = ""] = ut.split("?"), q = new URLSearchParams(kerdes);
  if (tabla === "profil") return ut;
  const mezo = tabla === "munka" ? "id" : "munka_id", ertek = q.getAll(mezo);
  if (tabla === "munka" && !ertek.length) return `${ut}&id=in.(${munkak.join(",")})`;
  return ertek.length === 1 && munkak.some((m) => ertek[0] === `eq.${m}`) ? ut : tilos();
}

/** A konfig `munkak` mezője: egy lista (zárva) vagy a kimondott "mind". Ami hiányzik vagy hibás, az nem kapcsolhatja ki a zárat. */
export function munkaZar(munkak) {
  if (munkak === "mind") return null;
  if (Array.isArray(munkak) && munkak.length && munkak.every((m) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(m))) return munkak;
  throw Object.assign(new Error("Az app hibásan van beállítva (konfig.json: munkak). Szólj a rendszergazdának."), { magyar: true });
}

export function kapcsolatNyit({ url, kulcs, munkak = null, tar = localStorage, hiv = (...a) => fetch(...a), most = () => Date.now() }) {
  let sajat = null;                                  // akié ez a lap; másik lapon beléphet más is
  let fut = 0;                                       // futó műveletek: ezeket oldalcsere nem vághatja félbe
  const kozben = async (fv) => { fut++; try { return await fv(); } finally { fut--; } };
  let kijelentkezes = 0;                             // a kilépés UTÁN befutó válasz ne léptessen vissza
  const olvas = () => { try { return JSON.parse(tar.getItem(TAR)); } catch { return null; } };

  sajat = olvas()?.ki ?? null;

  async function kuld(ut, { prefer = null, ...beallitas } = {}, jegy = null) {
    let valasz;
    try {
      valasz = await hiv(url + ut, {
        ...beallitas, cache: "no-store", signal: AbortSignal.timeout(IDO),
        headers: { apikey: kulcs, "Content-Type": "application/json", ...(prefer && { Prefer: prefer }), ...(jegy && { Authorization: `Bearer ${jegy}` }) },
      });
    } catch { throw new SzerverHiba("nincs_net", NINCS_NET); }
    let adat = null;
    try { adat = await valasz.json(); } catch { if (valasz.ok && valasz.status !== 204) throw new SzerverHiba("nincs_net", NINCS_NET); }
    return { ok: valasz.ok, status: valasz.status, adat };
  }

  /** `elozo`: a beváltott frissítő jegy. Ha a tárban már más áll, egy másik lap közben kilépett vagy mást léptetett be. */
  function eltesz(adat, sorszam, elozo = null) {
    if (sorszam !== kijelentkezes || (elozo && olvas()?.frissito !== elozo)) throw new SzerverHiba("lejart", LEJART);
    const m = { jegy: adat.access_token, frissito: adat.refresh_token, ki: adat.user.id,
      lejar: most() + (Math.max(120, Number(adat.expires_in) || 3600) - 60) * 1000 };
    tar.setItem(TAR, JSON.stringify(m));
    sajat = m.ki;
    return m;
  }

  /** A tárolt munkamenet, ha még mindig azé, aki ezt a lapot nyitotta: más nevében ne menjen kérés. */
  const enyem = () => { const m = olvas(); return m && m.ki === sajat ? m : null; };

  const zarral = (fv) => (globalThis.navigator?.locks ? navigator.locks.request(TAR, fv) : fv());
  let folyamatban = null;
  /** Friss jegy. `rossz`: az a jegy, amit a szerver épp visszautasított. */
  function frissit(rossz) {
    const sorszam = kijelentkezes;
    folyamatban ??= zarral(async () => {
      const m = enyem();
      if (!m) throw new SzerverHiba("lejart", LEJART);
      if (m.jegy !== rossz && most() < m.lejar) return m;     // egy másik lap már megújította
      const v = await kuld("/auth/v1/token?grant_type=refresh_token",
        { method: "POST", body: JSON.stringify({ refresh_token: m.frissito }) });
      if (v.ok && v.adat?.access_token) return eltesz(v.adat, sorszam, m.frissito);
      if (!VEGE.includes(v.adat?.error_code)) throw new SzerverHiba("szerver", `A szerver most nem válaszol (${v.status}). Próbáld újra.`);
      if (olvas()?.frissito === m.frissito) { tar.removeItem(TAR); sajat = null; }
      throw new SzerverHiba("lejart", LEJART);
    }).finally(() => { folyamatban = null; });
    return folyamatban;
  }

  async function hivas(ut, beallitas, torzs) {
    if (munkak) ut = zart(ut, munkak, torzs);
    let m = enyem();
    if (!m) throw new SzerverHiba("lejart", LEJART);
    if (most() >= m.lejar) m = await frissit(m.jegy);
    let v = await kuld(`/rest/v1/${ut}`, beallitas, m.jegy);
    if (v.status === 401) {                          // a 401-es kérés NEM futott le, ismételhető
      m = await frissit(m.jegy);
      v = await kuld(`/rest/v1/${ut}`, beallitas, m.jegy);
    }
    if (v.ok) return v.adat;
    if (v.status === 401) throw new SzerverHiba("lejart", LEJART);
    if (v.status === 403) throw new SzerverHiba("nincs_jog", "Ehhez nincs jogosultságod.", v.adat?.code);
    throw new SzerverHiba("szerver", `A szerver hibát jelzett (${v.status}). Próbáld újra.`, v.adat?.code);
  }

  return {
    belepve: () => Boolean(enyem()),
    ki: () => sajat,
    /** Másik lapon kiléptek vagy más lépett be: ezt a lapot újra kell tölteni. */
    idegen: () => (olvas()?.ki ?? null) !== sajat,
    /** Nem fut kérés. Félbevágott jegymegújításnál a régi jegy már elhasznált, az új pedig elveszne: ki lenne léptetve. */
    nyugodt: () => fut === 0,
    kozben,
    get: (vegpont) => kozben(() => hivas(vegpont)),
    rpc: (nev, parameterek) => kozben(() => hivas(`rpc/${nev}`, { method: "POST", body: JSON.stringify(parameterek) }, parameterek)),
    /** Egy új sor; a szerver visszaadja, mit tárolt. */
    felvesz: (tabla, sor, mezok) => kozben(() => hivas(`${tabla}?select=${mezok}`, { method: "POST", prefer: "return=representation", body: JSON.stringify(sor) }, sor)),
    /** Egy meglévő sor néhány mezője. Jog nélkül a szerver nem hibázik, hanem ÜRES listát ad: a hívónak meg kell néznie. */
    modosit: (vegpont, mezok) => kozben(() => hivas(vegpont, { method: "PATCH", prefer: "return=representation", body: JSON.stringify(mezok) })),
    belep: (email, jelszo) => kozben(async () => {
      const sorszam = kijelentkezes;
      const v = await kuld("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: email.trim(), password: jelszo }) });
      if (v.ok && v.adat?.access_token) { eltesz(v.adat, sorszam); return; }
      if (v.status === 429) throw new SzerverHiba("belepes", "Túl sok próbálkozás. Várj pár percet.");
      const ok = v.adat?.error_code;
      if (ok === "invalid_credentials") throw new SzerverHiba("belepes", "Hibás e-mail-cím vagy jelszó.");
      if (ok === "email_not_confirmed") throw new SzerverHiba("belepes", "Az e-mail-címed még nincs megerősítve. Szólj a rendszergazdának.");
      if (ok === "user_banned") throw new SzerverHiba("belepes", "Ezt a fiókot letiltották. Szólj a rendszergazdának.");
      throw new SzerverHiba("szerver", `A szerver most nem léptet be (${v.status}). Próbáld újra.`, ok);
    }),
    /** `scope=local`: csak ez a telefon lép ki. Az alapértelmezés a gépi programot is kiléptetné. */
    kilep: () => kozben(async () => {
      const m = olvas();
      kijelentkezes++;
      sajat = null;
      tar.removeItem(TAR);
      if (!m) return;
      try {
        let { jegy } = m;
        if (most() >= m.lejar) {                     // lejárt jeggyel a szerver nem zárná le a munkamenetet
          const v = await kuld("/auth/v1/token?grant_type=refresh_token", { method: "POST", keepalive: true, body: JSON.stringify({ refresh_token: m.frissito }) });
          jegy = v.adat?.access_token;
        }
        if (jegy) await kuld("/auth/v1/logout?scope=local", { method: "POST", keepalive: true }, jegy);
      } catch { /* net nélkül is ki kell tudni lépni */ }
    }),
  };
}
