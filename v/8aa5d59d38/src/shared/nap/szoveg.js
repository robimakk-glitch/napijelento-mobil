// src/shared/nap/szoveg.js – ékezet és kis-nagybetű nélküli összehasonlítás
export const sima = (x) => String(x ?? "").toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
export const szavak = (x) => sima(x).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Minden beírt szó szerepel-e valahol a szövegben, ékezet nélkül. */
export const talal = (keresett, szoveg) => { const s = sima(szoveg); return sima(keresett).split(/\s+/).every((x) => s.includes(x)); };
