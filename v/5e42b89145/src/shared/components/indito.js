// src/shared/components/indito.js
// AZ INDÍTÓ FELVÉTEL (a felhasználó terve): fellépés a finiserre, beülés, kulcs, füst. Naponta először a teljes, aznap utána csak a kulcsos vége.
// Nem <video>: azt az iPhone energiatakarékos módban nem indítja el magától. A H.264 képeket magunk bontjuk ki (`VideoDecoder`) és rajzoljuk vászonra.
export const KOCKA = 238;
const ALAP = 100 / 3, EREDETI = 125 / 3, ALLO = 25;                                    // egy kép ideje (ms); ALLO: amíg a kéz mozdulatlanul áll a kulcson
const atmenet = (i, tol, hossz) => { const x = Math.max(0, Math.min(1, (i - tol) / hossz)); return x * x * (3 - 2 * x); };
const all = (i) => i >= 184 && i < 198;
/** `ido[i]`: mikor kerül sorra az i. kép (ms); `vege`: ekkor kezd áttűnni a kész lapra. A csík idejét a `stilus.css` ehhez igazítja. */
function menet(elso, utolso, hossz) {
  const ido = [];
  for (let i = elso, t = 0; i < KOCKA; t += hossz(i++)) ido[i] = t;
  return { elso, ido, vege: Math.round(ido[utolso]) };
}
/** A felhasználó által jóváhagyott tempó: odamenés 1,2×, felmenés a lépcsőn 1,45×, utána fokozatosan vissza az alapra. A rövid: kulcs, lámpák, füst. */
export const TELJES = menet(0, 222, (i) => (all(i) ? ALLO : ALAP / (1.2 + .25 * atmenet(i, 32, 16) - .45 * atmenet(i, 94, 34))));
export const ROVID = menet(180, 232, (i) => (all(i) ? ALLO : EREDETI));
const ELORE = 12, TAR = "napi-indito", US = 41667, NAP = "napi.indito", MINDIG = "napi.indito.mindig";

/** Az `indito.bin`: a fejléc hossza (4 bájt), a fejléc (JSON: `codec`, `leiras`, `meret` képenként), utána a képek. Részletből is megy: annyi képet ad, amennyi már megjött; fejléc nélkül `null`. */
export function szetszed(bajtok) {
  if (bajtok.length < 4) return null;
  const hossz = new DataView(bajtok.buffer, bajtok.byteOffset).getUint32(0, true);
  if (hossz > 20000) throw rossz("rossz fejléc");
  if (bajtok.length < 4 + hossz) return null;
  const { codec, leiras, meret } = JSON.parse(new TextDecoder().decode(bajtok.subarray(4, 4 + hossz))), kepek = [];
  let hol = 4 + hossz;
  for (const m of meret) { if (hol + m > bajtok.length) break; kepek.push(bajtok.subarray(hol, hol += m)); }
  return { kepek, teljes: kepek.length === KOCKA && hol === bajtok.length, beall: { codec, description: Uint8Array.from(atob(leiras), (c) => c.charCodeAt(0)), optimizeForLatency: true } };
}

/** A böngésző ki tudja-e bontani a felvételt. Ha nem, le sem töltjük. */
export const lejatszhato = () => typeof VideoDecoder === "function";
const tudja = async () => lejatszhato() && (await VideoDecoder.isConfigSupported({ codec: "avc1.42e01f", codedWidth: 720, codedHeight: 1280 })).supported;

/** A Munkák lap kapcsolója: ezen a telefonon minden megnyitáskor a teljes felvétel menjen. */
export const mindigTeljes = () => localStorage.getItem(MINDIG) === "1";
export const mindigTeljesIr = (be) => { if (be) localStorage.setItem(MINDIG, "1"); else localStorage.removeItem(MINDIG); };

export const valtozat = (utoljara, ma, mindig = false) => (utoljara === ma && !mindig ? ROVID : TELJES);

/** Egyszer töltődik le: utána az app saját tárolójából jön, hálózat nélkül. A kiadott fájl neve a tartalmából készül, ezért az új felvétel új néven jön, a régi törlődik. */
async function letolt(cim, jott) {
  if (!await tudja()) return null;
  const tar = await globalThis.caches?.open(TAR).catch(() => null), bent = await tar?.match(cim).catch(() => null);
  if (bent) try { return await beolvas(bent, jott); } catch (h) { await tar.delete(cim).catch(() => {}); throw h; }        // sérült példány: legközelebb újra letölti
  // `force-cache`: ha a tároló tele van, a böngésző saját példánya akkor is megspórolja az újabb letöltést
  const v = await fetch(cim, { cache: "force-cache", priority: "low" });
  let film;
  try { film = await beolvas(v, jott); } catch (h) {
    if (h.rossz) fetch(cim, { cache: "reload", priority: "low" }).catch(() => {});       // a rossz választ se őrizze meg a telefon; hálózati hibánál nincs mit cserélni
    throw h;
  }
  if (tar) {                                         // előbb a régi megy ki, hogy az újnak legyen helye
    tar.keys().then((k) => Promise.all(k.map((x) => tar.delete(x)))).then(() => tar.put(cim, new Response(film.bajtok))).catch((h) => console.warn(h));
  }
  return film;
}

const rossz = (szoveg) => Object.assign(new Error(`indító felvétel: ${szoveg}`), { rossz: true });

async function beolvas(v, jott) {
  if (!v.ok) throw rossz(v.status);
  const olvaso = v.body.getReader();
  let bajtok = new Uint8Array(5e6), hossz = 0;
  for (;;) {
    const { done, value } = await olvaso.read();
    if (done) break;
    if (hossz + value.length > bajtok.length) { const uj = new Uint8Array((hossz + value.length) * 2); uj.set(bajtok); bajtok = uj; }
    bajtok.set(value, hossz); hossz += value.length;
    jott(bajtok.subarray(0, hossz));
  }
  const film = szetszed(bajtok.subarray(0, hossz));
  if (!film?.teljes) throw rossz("hiányos");
  return { ...film, bajtok: bajtok.subarray(0, hossz) };
}

/** Kibontó: a kész képet `kapott(sorszám, kép)` veszi át és zárja be. */
function kibonto(film, kapott, hiba) {
  const b = new VideoDecoder({ error: hiba, output(f) {
    const i = Math.round(f.timestamp / US);
    createImageBitmap(f).then((kep) => kapott(i, kep), hiba).finally(() => f.close());
  } });
  b.configure(film.beall);
  return { ad: (i, kulcs) => b.decode(new EncodedVideoChunk({ type: kulcs ? "key" : "delta", timestamp: i * US, data: film.kepek[i] })), vege: () => b.flush().catch(() => {}), zar() { if (b.state !== "closed") b.close(); } };
}

/** `indul()` ígérete: mennyi ideig látszódjon még az indító kép (ms); 0, ha a felvétel `varas` alatt nem ért le, `turelem` alatt nem indult el, vagy a telefonon ki van kapcsolva a mozgás. */
export function inditoNyit(elem, ma, { varas = 4000, turelem = 2000, csendes = matchMedia("(prefers-reduced-motion: reduce)").matches } = {}) {
  const v = valtozat(localStorage.getItem(NAP), ma, mindigTeljes()), vaszon = elem.querySelector("canvas"), g = vaszon.getContext("2d");
  let megy = false, elsoKesz = false;
  elem.classList.toggle("rovid", v === ROVID);
  const elso = (bajtok) => {                         // amíg a többi jön, az első kép már látszik
    if (elsoKesz) return;
    const film = szetszed(bajtok);
    if (!film?.kepek[v.elso]) return;
    elsoKesz = true;
    const b = kibonto(film, (_, kep) => { if (!megy) g.drawImage(kep, 0, 0, vaszon.width, vaszon.height); kep.close(); b.zar(); }, () => b.zar());
    b.ad(v.elso, true); b.vege();
  };
  const film = csendes ? Promise.resolve(null) : Promise.race([letolt(elem.dataset.kepek, elso).catch((h) => { console.warn(h); return null; }), new Promise((k) => setTimeout(k, varas, null))]);

  /** Az ígéret az első kirajzolt képnél teljesül. Egyszerre legfeljebb ELORE kép van úton: mind a 238 kibontva közel 900 MB lenne. */
  const lejatszik = (film) => new Promise((elindult, hiba) => {
    const kesz = new Map();
    let leallt = false, kovetkezo = v.elso, uton = 0, cel = v.elso, rajzolt = v.elso - 1, kezdet = 0;
    const b = kibonto(film, (i, kep) => {
      uton--;
      if (leallt || i <= rajzolt || !elem.isConnected) return kep.close();
      for (const [x, regi] of kesz) if (x < i && i <= cel) { regi.close(); kesz.delete(x); }       // megakadás után csak a legfrissebb kell
      kesz.set(i, kep);
    }, (h) => { takarit(); hiba(h); });              // menet közben is leállhat: az utolsó kép marad
    const takarit = () => { leallt = true; b.zar(); for (const kep of kesz.values()) kep.close(); kesz.clear(); };
    const lepes = () => {
      if (leallt || !elem.isConnected) return takarit();
      if (kezdet) for (const most = performance.now() - kezdet; cel < KOCKA - 1 && v.ido[cel + 1] <= most;) cel++;
      const i = Math.max(-1, ...[...kesz.keys()].filter((x) => x <= cel));
      if (i >= 0) {
        g.drawImage(kesz.get(i), 0, 0, vaszon.width, vaszon.height);
        rajzolt = i;
        for (const [x, kep] of kesz) if (x <= i) { kep.close(); kesz.delete(x); }
        if (!kezdet) { megy = true; kezdet = performance.now(); elindult(true); }
      }
      if (rajzolt === KOCKA - 1) return takarit();
      try {
        for (; kovetkezo < KOCKA && uton < ELORE && kovetkezo < cel + ELORE; uton++) { b.ad(kovetkezo, kovetkezo === v.elso); if (++kovetkezo === KOCKA) b.vege(); }
      } catch (h) { takarit(); return hiba(h); }
      requestAnimationFrame(lepes);
    };
    lepes();
  });
  return {
    async indul() {
      const f = await film;
      // a képek kibontása is elakadhat: az indító kép akkor se maradjon a belépés előtt
      const ment = !!f && elem.isConnected && await Promise.race([lejatszik(f).catch((h) => { console.warn(h); return false; }), new Promise((kesz) => setTimeout(kesz, turelem, false))]);
      if (ment) localStorage.setItem(NAP, ma);
      elem.classList.add("mehet");
      return ment ? v.vege : 0;
    },
  };
}
