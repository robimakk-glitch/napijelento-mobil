// src/shared/components/fejlec.js – a munka fejléce: kerek vissza-nyíl, mellette a munka neve; az egész sor visszavisz a munkákhoz
import { el } from "./elemek.js";

export const munkaFejlec = (nev, vissza, alatta = "Vissza a munkákhoz") => el("header.fejlec.munkafej", {}, el("button.vissza", { type: "button", onclick: () => vissza() },
  el("span.vissza-kor", { "aria-hidden": "true" }), el("span.vissza-szoveg", {}, el("b", {}, nev || "(névtelen)"), el("small", {}, alatta))));
