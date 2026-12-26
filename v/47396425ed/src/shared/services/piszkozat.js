// src/shared/services/piszkozat.js
// A FÉLIG BEÍRT NAP a telefonon: a telefon a háttérben lévő oldalt bármikor bezárhatja, a bejelentkezés lejárhat.
// Emberhez, munkához és naphoz kötött; mentéskor, eldobáskor és kilépéskor törlődik. Egy napnak egy piszkozata van, és csak
// a legutóbb megnyitott lapja (`iro`) írhatja: egy otthagyott lap késve befejeződő mentése ne vigye el a frissebb beírást.
const ELO = "napi.piszkozat.";
const kulcs = (ki, munka, datum) => `${ELO}${ki}.${munka}.${datum}`;
// A JSON a NaN-ból null-t csinálna, és az elírt szám „nincs adat"-nak látszana.
const ki_ = (_, v) => (typeof v === "number" && !Number.isFinite(v) ? "#hibas" : v);
const be_ = (_, v) => (v === "#hibas" ? NaN : v);

export function piszkozatNyit(tar = localStorage) {
  const kulcsok = () => Array.from({ length: tar.length }, (_, i) => tar.key(i)).filter((k) => k?.startsWith(ELO));
  let kilepett = false;
  const olvas = (ki, munka, datum) => { try { return JSON.parse(tar.getItem(kulcs(ki, munka, datum)), be_); } catch { return null; } };
  const mase = (ki, munka, datum, iro) => { const p = olvas(ki, munka, datum); return Boolean(p) && p.iro !== iro; };
  return {
    olvas,
    /** Igaz, ha a napot azóta egy másik lapon írják tovább. */
    mase,
    /** `atvesz`: a frissen megnyitott lap veszi át az írást. Hamis, ha a telefon nem engedte eltenni (megtelt vagy tiltott tár). */
    ment(ki, munka, datum, iro, adat, atvesz = false) {
      if (kilepett || (!atvesz && mase(ki, munka, datum, iro))) return true;
      try { tar.setItem(kulcs(ki, munka, datum), JSON.stringify({ ...adat, iro }, ki_)); return true; } catch { return false; }
    },
    torol(ki, munka, datum, iro, atvesz = false) { if (atvesz || !mase(ki, munka, datum, iro)) tar.removeItem(kulcs(ki, munka, datum)); },
    lista(ki) { return kulcsok().filter((k) => k.startsWith(`${ELO}${ki}.`)).map((k) => { const [munka, datum] = k.slice(ELO.length + ki.length + 1).split("."); return { munka, datum }; }); },
    /** `ki`: akié maradhat; null = kilépés: minden törlődik, és egy még futó mentés sem írhat vissza semmit. */
    urit(ki = null) { kilepett ||= ki === null; for (const k of kulcsok()) if (ki === null || !k.startsWith(`${ELO}${ki}.`)) tar.removeItem(k); },
  };
}
