// src/app.js
// INDULÁS ÉS LAPVÁLTÁS. A cím `#/nap/<munka>/<dátum>`; dátum nélkül mindig a MAI nap (éjfél után is). A kezdőlap a havi nézet: `#/honap/<munka>/<év-hó>`.
import { belepesLap } from "./pages/belepes/belepes.js";
import { honapLap } from "./pages/honap/honap.js";
import { koltsegvetesLap } from "./pages/koltsegvetes/koltsegvetes.js";
import { csoportokAlaphelyzet, munkakLap, varoLap } from "./pages/munkak/munkak.js";
import { napLap } from "./pages/nap/nap.js";
import { el, hibaLap, toltes } from "./shared/components/elemek.js";
import { joHonap } from "./shared/nap/honap.js";
import { datumSzoveg, jo } from "./shared/nap/megjelenites.js";
import { frissitesNyit } from "./shared/services/frissites.js";
import { kapcsolatNyit, munkaZar } from "./shared/services/kapcsolat.js";
import { munkaAllapotIr, munkakOlvas, munkaSzamokOlvas, profilOlvas } from "./shared/services/munkak.js";
import { piszkozatNyit } from "./shared/services/piszkozat.js";

const gyoker = document.getElementById("app"), UTOLSO = "napi.utolso";
const INDITO = 2900, ATTUNES = 900, ALLO = 400, KEPRE = 4000, VALTASRA = 2000;       // ms
let indito = document.querySelector(".indito"), inditoVege = null, atugrik = false;
const varj = (ms) => new Promise((k) => setTimeout(k, ms));
/** A képek letöltve és kicsomagolva; hiba vagy lassú net sem tarthatja fel az indulást. */
const kepek = Promise.race([Promise.all([...document.querySelectorAll('link[rel="preload"][as="image"]')].map((l) => { const k = new Image(); k.src = l.href; return k.decode().catch(() => {}); })), varj(KEPRE)]);
let mozgas = null;                                   // a mozgás kezdete: ígéret, a kezdés idejével
/** Új kiadás után a képek újra letöltődnek: addig az első képkocka áll. Amennyit állt, annyival rövidebb a kezdő szünete. */
const mozgasIndul = () => (mozgas ??= kepek.then(() => {
  const allt = Math.min(ALLO, performance.now());
  indito?.getAnimations?.({ subtree: true }).forEach((a) => { a.currentTime = allt; });
  indito?.classList.add("mehet");
  return performance.now() - allt;
}));
indito?.addEventListener("click", () => { atugrik = true; inditoVege?.(); });
const FRISS = 5 * 60 * 1000;                         // ennél régebbi lapot előtérbe kerüléskor újraolvasunk
let alvValaszt = false;                              // a konfig kapcsolója: a „Mi · Cég · Mindkettő” csak az sql/39 lefutása után menthető
let kapcsolat = null, profil = null, sorszam = 0, rajzolva = 0, rajzoltNap = null, nezett = null;   // `nezett`: az utoljára megnyitott nap, a hónap erre gördül
let nezettHonap = null;                              // [munka, hónap]: a költségvetésből ide lépünk vissza
let hir = null;                                      // egyszer kiírt siker a munkalistán (lezárás, visszanyitás)
let foglalt = () => false;                           // igaz, amíg nem mentett beírás van a nyitott napon
const piszkozat = piszkozatNyit();
/** Új változatra csak akkor váltunk, ha a képernyőn nincs félbehagyott munka: futó kérés, beírás, mentés, nyitott beosztás vagy kitöltött mező. */
const frissites = frissitesNyit({ szabad: () => (kapcsolat?.nyugodt() ?? true) && !foglalt() && !document.querySelector("dialog[open]") && !document.activeElement?.matches("input, select") &&
  ![...document.querySelectorAll("form input")].some((m) => m.value) });

const ma = () => datumSzoveg(new Date());
const utolso = () => { const [ki, munka] = (localStorage.getItem(UTOLSO) ?? "").split("|"); return ki === kapcsolat.ki() ? munka : null; };
const megy = (cim) => { if (location.hash === cim) lap(); else location.hash = cim; };

const napra = (munka) => (d) => megy(d === ma() ? `#/nap/${munka}` : `#/nap/${munka}/${d}`);

/** Kész lap kirajzolása. Az index.html indító képe az elsőnél tűnik el, de legalább INDITO ideig látszik (a felhasználó kérése), vagy koppintásig; a lap alatta már betöltődik. */
function rajzol(...elemek) {
  gyoker.replaceChildren(...elemek);
  if (!indito || inditoVege) return;
  inditoVege = () => { indito?.classList.add("vege"); setTimeout(() => { indito?.remove(); indito = null; }, ATTUNES); };
  if (atugrik) inditoVege(); else mozgasIndul().then((kezdet) => setTimeout(inditoVege, Math.max(0, INDITO - (performance.now() - kezdet))));
}

async function kilep() {
  if (piszkozat.lista(kapcsolat.ki()).length && !confirm("Van nem mentett napod. Ha kilépsz, a beírás elvész. Kilépsz?")) return;
  piszkozat.urit();
  localStorage.removeItem(UTOLSO);
  await Promise.race([kapcsolat.kilep(), new Promise((k) => setTimeout(k, 3000))]);
  piszkozat.urit();
  location.replace(location.pathname);               // új lap: a memóriában se maradjon adat
}

function belepes(uzenet = "") {
  profil = null; hir = null; csoportokAlaphelyzet();
  rajzol(belepesLap({ uzenet, belep: async (email, jelszo) => { await kapcsolat.belep(email, jelszo); piszkozat.urit(kapcsolat.ki()); lap(); } }));
}

async function lap() {
  if (frissites.valt()) return;
  const en = ++sorszam, ervenyes = () => en === sorszam;       // a közben elhagyott lap válasza ne rajzoljon
  rajzoltNap = ma(); rajzolva = Date.now(); foglalt = () => false;
  if (!kapcsolat.belepve()) return belepes();
  gyoker.replaceChildren(toltes());
  /** Az elhagyott lapról küldött mentés hibája: a most látott lap tetejére kerül, ha épp nincs olyan, a munkalistára. */
  const kuldo = kapcsolat.ki(), elhagyva = (szoveg) => {
    if (!kapcsolat.belepve() || kapcsolat.ki() !== kuldo) return;
    const hely = gyoker.querySelector("main.tartalom"), doboz = el("div.figy", { role: "alert" }, szoveg);
    if (hely) { hely.prepend(doboz); doboz.scrollIntoView({ block: "nearest" }); } else hir = { rossz: true, szoveg };
  };
  /** Lezárás vagy visszanyitás, utána a munkalista. Ha közben elhagyták a lapot, nem ugrik el, de az eredmény a listán akkor is megjelenik. */
  const valt = async (id, allapot, nevSzoveg) => {
    const ki = kapcsolat.ki(), enyem = () => kapcsolat.belepve() && kapcsolat.ki() === ki;
    try { await munkaAllapotIr(kapcsolat, id, allapot); } catch (hiba) {
      if (ervenyes() && hiba.kod === "lejart") { if (kapcsolat.idegen()) return location.reload(); sorszam++; return belepes(hiba.message); }
      if (ervenyes() || !enyem()) throw hiba;
      hir = { rossz: true, szoveg: `${nevSzoveg}: a ${allapot === "lezart" ? "lezárás" : "visszanyitás"} nem biztos, hogy sikerült. ${hiba.kod ? hiba.message : "Váratlan hiba történt."}` };
      if (location.hash === "#/munkak") lap();
      throw hiba;
    }
    if (!enyem()) return;
    hir = { szoveg: allapot === "lezart" ? `Lezárva: ${nevSzoveg}. Lent, a Lezárt munkák között találod.` : `Újra futó munka: ${nevSzoveg}.` };
    if (ervenyes() || location.hash === "#/munkak") megy("#/munkak");
  };
  try {
    const olvasott = profil ?? await profilOlvas(kapcsolat);
    if (!ervenyes()) return;
    profil = olvasott;
    if (olvasott?.aktiv === false) piszkozat.urit("");   // letiltott fiók: a félbehagyott nap se maradjon a telefonon ("" = senkié sem maradhat)
    if (!profil?.aktiv) { profil = null; return rajzol(varoLap({ ujra: lap, kilep })); }
    const [, nev, munka, kert] = location.hash.split("/");
    if (nev === "nap" && /^[0-9a-f-]{36}$/i.test(munka ?? "")) {
      const datum = nezett = jo(kert) ? kert : ma();
      const kesz = await napLap({ kapcsolat, elhagyva, piszkozat, ervenyes, alvValaszt, kiNev: profil.nev, munka, datum, ma: ma(), ujra: () => { if (ervenyes()) megy(datum === ma() ? `#/nap/${munka}` : `#/nap/${munka}/${datum}`); },
        lejart: (uzenet) => { if (ervenyes()) { sorszam++; belepes(uzenet); } }, foglalt: (fv) => { if (ervenyes()) foglalt = fv; },
        munkakhoz: () => megy("#/munkak"), napra: napra(munka), honapra: () => megy(`#/honap/${munka}/${datum.slice(0, 7)}`) });
      if (!ervenyes()) return;
      localStorage.setItem(UTOLSO, `${kapcsolat.ki()}|${munka}`);
      return rajzol(kesz);
    }
    if (nev === "honap" && /^[0-9a-f-]{36}$/i.test(munka ?? "")) {
      const honap = joHonap(kert) ? kert : ma().slice(0, 7);
      nezettHonap = [munka, honap];
      const kesz = await honapLap({ kapcsolat, munka, honap, koltsegvetesre: () => megy(`#/koltsegvetes/${munka}`), ma: ma(), napra: napra(munka), honapra: (h) => megy(`#/honap/${munka}/${h}`),
        felbe: piszkozat.lista(kapcsolat.ki()).filter((p) => p.munka === munka).map((p) => p.datum), munkakhoz: () => megy("#/munkak"),
        nemMentett: () => piszkozat.lista(kapcsolat.ki()).filter((p) => p.munka === munka).map((p) => p.datum), valt: (allapot, nevSzoveg) => valt(munka, allapot, nevSzoveg) });
      if (!ervenyes()) return;
      localStorage.setItem(UTOLSO, `${kapcsolat.ki()}|${munka}`);
      rajzol(kesz);
      return (kesz.querySelector(`[data-datum="${nezett}"]`) ?? kesz.querySelector(".ma"))?.scrollIntoView({ block: "nearest" });
    }
    if (nev === "koltsegvetes" && /^[0-9a-f-]{36}$/i.test(munka ?? "")) {
      const kesz = await koltsegvetesLap({ kapcsolat, elhagyva, munka, vissza: () => megy(`#/honap/${munka}${nezettHonap?.[0] === munka ? `/${nezettHonap[1]}` : ""}`), foglalt: (fv) => { if (ervenyes()) foglalt = fv; } });
      if (!ervenyes()) return;
      localStorage.setItem(UTOLSO, `${kapcsolat.ki()}|${munka}`);
      return rajzol(kesz);
    }
    const { futo: munkak, lezart } = await munkakOlvas(kapcsolat, utolso());
    if (!ervenyes()) return;
    if (nev !== "munkak" && munkak.length === 1) return location.replace(`#/honap/${munkak[0].id}`);
    const lista = munkakLap({ munkak, lezart, hir, nev: profil.nev, utolso: utolso(), felbe: piszkozat.lista(kapcsolat.ki()), ma: ma(), nyit: (id) => megy(`#/honap/${id}`), napra: (p) => megy(`#/nap/${p.munka}/${p.datum}`), kilep });
    hir = null;
    rajzol(lista.elem);
    if (!munkak.length && !lezart.length) return;
    // A számok nélkül is használható a lista: csak a lejárt belépés állítja meg.
    const szamok = await munkaSzamokOlvas(kapcsolat).catch((hiba) => { if (hiba.kod === "lejart") throw hiba; console.error(hiba); return null; });
    if (ervenyes()) lista.szamok(szamok);
  } catch (hiba) {
    if (!ervenyes()) return;
    if (hiba.kod === "lejart" && kapcsolat.idegen()) return location.reload();
    if (hiba.kod === "lejart") return belepes(hiba.message);
    const elemek = [hibaLap(hiba, lap)];
    if (/^#\/(nap|honap|koltsegvetes)\//.test(location.hash)) elemek.push(Object.assign(document.createElement("a"), { href: "#/munkak", className: "vissza-link", textContent: "Vissza a munkákhoz" }));
    elemek.push(Object.assign(document.createElement("button"), { type: "button", className: "mas hiba-kilep", textContent: "Kilépés", onclick: kilep }));
    rajzol(...elemek);
  }
}

async function indul() {
  // Más oldal keretében láthatatlanul az app fölé lehetne csalni a koppintást; ezt a tárhelyen fejléccel nem tudjuk tiltani.
  if (window.top !== window.self) return rajzol("Az app más oldalba ágyazva nem indul el. Nyisd meg külön.");
  gyoker.replaceChildren(toltes());
  // Induláskor előbb a változat: ha a mozgás közben váltanánk át, az egész elölről kezdődne. Lassú netnél nem várunk rá tovább.
  if (!mozgas && await Promise.race([frissites.keres(), varj(VALTASRA)]) === true) await varj(10000);       // közben betölt az új oldal
  mozgasIndul();
  try {
    const v = await fetch("konfig.json", { cache: "no-store" });
    if (!v.ok) throw Object.assign(new Error("Az app nincs beállítva (hiányzik a konfig.json). Szólj a rendszergazdának."), { magyar: true });
    const { url, kulcs, munkak, ki_csinalta } = await v.json();
    alvValaszt = ki_csinalta === true;
    kapcsolat = kapcsolatNyit({ url: url.replace(/\/+$/, ""), kulcs, munkak: munkaZar(munkak) });
  } catch (hiba) {
    if (hiba instanceof TypeError) Object.assign(hiba, { message: "Nem érem el az oldalt. Nézd meg, van-e internet.", magyar: true });
    return rajzol(hibaLap(hiba, indul));
  }
  addEventListener("hashchange", lap);
  // Másik lapon kiléptek vagy más lépett be: ez a lap se mutassa tovább az előző ember adatait.
  addEventListener("storage", () => { if (kapcsolat.idegen()) location.reload(); });
  addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });   // a „Vissza” gomb régi képernyőt hozna elő
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    frissites.keres();
    if (kapcsolat.belepve() && kapcsolat.nyugodt() && !foglalt() && (rajzoltNap !== ma() || Date.now() - rajzolva > FRISS)) lap();
  });
  await lap();
}
indul();
