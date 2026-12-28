// src/shared/components/indito.js
// AZ INDÍTÓ FELVÉTEL (a felhasználó terve): fellépés a finiserre, kulcs, indulás. Naponta először a teljes, aznap utána csak a kulcsos vége.
// Képsorozat, nem <video>: azt az iPhone energiatakarékos módban nem indítja el magától.
export const KOCKA = 110, FPS = 27.5;
export const TELJES = { elso: 0, vege: 3500 }, ROVID = { elso: 49, vege: 1700 };       // `vege` (ms): ekkor kezd áttűnni a kész lapra
const ELORE = 10, NAP = "napi.indito";

/** Az `indito.bin` egymás után fűzött webp képek: mindegyik fejléce megmondja a saját hosszát. Vissza: [kész képek, a félbevágott maradék]. */
export function szetszed(bajtok) {
  const kepek = [];
  let hol = 0;
  for (;;) {
    if (bajtok.length - hol < 12) break;
    const hossz = 8 + new DataView(bajtok.buffer, bajtok.byteOffset + hol).getUint32(4, true);
    if (bajtok.length - hol < hossz) break;
    kepek.push(new Blob([bajtok.subarray(hol, hol + hossz)], { type: "image/webp" }));
    hol += hossz;
  }
  return [kepek, bajtok.slice(hol)];
}

export const valtozat = (utoljara, ma) => (utoljara === ma ? ROVID : TELJES);

async function letolt(cim, jott) {
  // A kiadott fájl neve a tartalmából készül, ezért a telefonon lévő példány mindig jó: nem kérdezünk rá újra.
  const v = await fetch(cim, { cache: "force-cache", priority: "low" }), kepek = [];
  if (!v.ok) throw new Error(`indító felvétel: ${v.status}`);
  const olvaso = v.body.getReader();
  for (let maradt = new Uint8Array(0); ;) {
    const { done, value } = await olvaso.read();
    if (done) break;
    const egyben = new Uint8Array(maradt.length + value.length);
    egyben.set(maradt); egyben.set(value, maradt.length);
    const [uj, m] = szetszed(egyben);
    maradt = m;
    if (uj.length) { kepek.push(...uj); jott(kepek); }
  }
  if (kepek.length !== KOCKA) throw new Error(`indító felvétel: ${kepek.length} kép`);
  return kepek;
}

/** `indul()` ígérete: mennyi ideig látszódjon még az indító kép (ms); 0, ha a felvétel `varas` alatt nem ért le, `turelem` alatt nem indult el, vagy a telefonon ki van kapcsolva a mozgás. */
export function inditoNyit(elem, ma, { varas = 4000, turelem = 2000, csendes = matchMedia("(prefers-reduced-motion: reduce)").matches } = {}) {
  const v = valtozat(localStorage.getItem(NAP), ma), vaszon = elem.querySelector("canvas"), g = vaszon.getContext("2d");
  let megy = false, elsoKesz = false;
  elem.classList.toggle("rovid", v === ROVID);
  const elso = (kepek) => {                          // amíg a többi jön, az első kép már látszik
    if (elsoKesz || !kepek[v.elso]) return;
    elsoKesz = true;
    createImageBitmap(kepek[v.elso]).then((k) => { if (!megy) g.drawImage(k, 0, 0, vaszon.width, vaszon.height); k.close(); }).catch(() => {});
  };
  const hibas = (h) => {
    console.warn(h);
    fetch(elem.dataset.kepek, { cache: "reload", priority: "low" }).catch(() => {});       // a rossz választ se őrizze meg a telefon
    return null;
  };
  const kepek = csendes ? Promise.resolve(null) : Promise.race([letolt(elem.dataset.kepek, elso).catch(hibas), new Promise((k) => setTimeout(k, varas, null))]);

  /** Egyszerre csak néhány kép van kibontva: mind a 110 több mint 200 MB lenne. */
  async function lejatszik(k) {
    const kesz = new Map();
    let kell = v.elso, kovetkezo = v.elso;
    const bont = () => {
      const most = [];
      for (; kovetkezo < k.length && kovetkezo < kell + ELORE; kovetkezo++) {
        const i = kovetkezo;
        most.push(createImageBitmap(k[i]).then((kep) => { if (i < kell || !elem.isConnected) kep.close(); else kesz.set(i, kep); }, () => {}));
      }
      return Promise.all(most);
    };
    await bont();
    megy = true;
    const kezdet = performance.now();
    const lepes = () => {
      const cel = Math.min(k.length - 1, v.elso + Math.floor((performance.now() - kezdet) * FPS / 1000));
      const i = Math.max(-1, ...[...kesz.keys()].filter((x) => x <= cel));
      if (i >= 0) g.drawImage(kesz.get(i), 0, 0, vaszon.width, vaszon.height);
      for (const [x, kep] of kesz) if (x <= i || !elem.isConnected) { kep.close(); kesz.delete(x); }
      kell = Math.max(kell, i + 1); kovetkezo = Math.max(kovetkezo, cel);
      if (!elem.isConnected || i === k.length - 1) return;
      bont(); requestAnimationFrame(lepes);
    };
    lepes();
  }
  return {
    async indul() {
      const k = await kepek;
      // a képek kibontása is elakadhat: az indító kép akkor se maradjon a belépés előtt
      const ment = !!k && elem.isConnected && await Promise.race([lejatszik(k).then(() => true), new Promise((kesz) => setTimeout(kesz, turelem, false))]);
      if (ment) localStorage.setItem(NAP, ma);
      elem.classList.add("mehet");
      return ment ? v.vege : 0;
    },
  };
}
