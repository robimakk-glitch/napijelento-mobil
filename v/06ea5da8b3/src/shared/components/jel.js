// src/shared/components/jel.js – vonalas ikon; csak dísz, a felolvasó kihagyja
const NS = "http://www.w3.org/2000/svg";

/** `meret`: a rajz belső mérete, `ut`: a vonal (SVG `d`). Színt és nagyságot a lap CSS-e ad. */
export function vonalJel(meret, ut) {
  const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  s.setAttribute("viewBox", `0 0 ${meret} ${meret}`); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", ut); s.append(p);
  return s;
}
