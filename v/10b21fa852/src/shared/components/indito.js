// src/shared/components/indito.js
// AZ INDÍTÓ FELVÉTEL (a felhasználó terve): kulcselfordítás, lámpák, füst. Minden megnyitáskor ez megy.
// Nem <video>: azt az iPhone energiatakarékos módban nem indítja el magától. A H.264 képeket magunk bontjuk ki (`VideoDecoder`) és rajzoljuk vászonra.
export const KOCKA = 58;
const KEPIDO = 125 / 3, ALLO = 25;                                                     // egy kép ideje (ms); ALLO: amíg a kéz mozdulatlanul áll a kulcson
/** `IDO[i]`: mikor kerül sorra az i. kép (ms); `VEGE`: ekkor kezd áttűnni a kész lapra. A csík idejét a `stilus.css` ehhez igazítja. */
export const IDO = [0];
for (let i = 0; i < KOCKA - 1; i++) IDO.push(IDO[i] + (i >= 4 && i < 18 ? ALLO : KEPIDO));
export const VEGE = Math.round(IDO[52]);
const ELORE = 12, TAR = "napi-indito", US = 41667;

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
const tudja = async () => typeof VideoDecoder === "function" && (await VideoDecoder.isConfigSupported({ codec: "avc1.42e01f", codedWidth: 720, codedHeight: 1280 })).supported;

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
  let bajtok = new Uint8Array(2e6), hossz = 0;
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
export function inditoNyit(elem, { varas = 4000, turelem = 2000, csendes = matchMedia("(prefers-reduced-motion: reduce)").matches } = {}) {
  const vaszon = elem.querySelector("canvas"), g = vaszon.getContext("2d");
  let megy = false, elsoKesz = false;
  const elso = (bajtok) => {                         // amíg a többi jön, az első kép már látszik
    if (elsoKesz) return;
    const film = szetszed(bajtok);
    if (!film?.kepek[0]) return;
    elsoKesz = true;
    const b = kibonto(film, (_, kep) => { if (!megy) g.drawImage(kep, 0, 0, vaszon.width, vaszon.height); kep.close(); b.zar(); }, () => b.zar());
    b.ad(0, true); b.vege();
  };
  const film = csendes ? Promise.resolve(null) : Promise.race([letolt(elem.dataset.kepek, elso).catch((h) => { console.warn(h); return null; }), new Promise((k) => setTimeout(k, varas, null))]);

  /** Az ígéret az első kirajzolt képnél teljesül. Egyszerre legfeljebb ELORE kép van úton: mind az 58 kibontva több mint 200 MB lenne. */
  const lejatszik = (film) => new Promise((elindult, hiba) => {
    const kesz = new Map();
    let leallt = false, kovetkezo = 0, uton = 0, cel = 0, rajzolt = -1, kezdet = 0;
    const b = kibonto(film, (i, kep) => {
      uton--;
      if (leallt || i <= rajzolt || !elem.isConnected) return kep.close();
      for (const [x, regi] of kesz) if (x < i && i <= cel) { regi.close(); kesz.delete(x); }       // megakadás után csak a legfrissebb kell
      kesz.set(i, kep);
    }, (h) => { takarit(); hiba(h); });              // menet közben is leállhat: az utolsó kép marad
    const takarit = () => { leallt = true; b.zar(); for (const kep of kesz.values()) kep.close(); kesz.clear(); };
    const lepes = () => {
      if (leallt || !elem.isConnected) return takarit();
      if (kezdet) for (const most = performance.now() - kezdet; cel < KOCKA - 1 && IDO[cel + 1] <= most;) cel++;
      const i = Math.max(-1, ...[...kesz.keys()].filter((x) => x <= cel));
      if (i >= 0) {
        g.drawImage(kesz.get(i), 0, 0, vaszon.width, vaszon.height);
        rajzolt = i;
        for (const [x, kep] of kesz) if (x <= i) { kep.close(); kesz.delete(x); }
        if (!kezdet) { megy = true; kezdet = performance.now(); elindult(true); }
      }
      if (rajzolt === KOCKA - 1) return takarit();
      try {
        for (; kovetkezo < KOCKA && uton < ELORE && kovetkezo < cel + ELORE; uton++) { b.ad(kovetkezo, kovetkezo === 0); if (++kovetkezo === KOCKA) b.vege(); }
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
      elem.classList.add("mehet");
      return ment ? VEGE : 0;
    },
  };
}
