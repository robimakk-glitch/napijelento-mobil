// src/shared/nap/szoveg.js – ékezet és kis-nagybetű nélküli összehasonlítás
export const sima = (x) => String(x ?? "").toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
export const szavak = (x) => sima(x).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
