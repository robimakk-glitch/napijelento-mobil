// src/shared/components/monogram.js – színes kör a névvel, aki a napot írta
import { avatarSzin, monogram } from "../nap/ki.js";
import { el } from "./elemek.js";

/** `nevvel`: a név mellette áll, ezért a kört a felolvasó kihagyja. */
export function monogramKor(nev, nevvel = false) {
  const kor = el("span.monogram", nevvel ? { "aria-hidden": "true" } : { role: "img", "aria-label": nev, title: nev }, monogram(nev) || "?");
  kor.style.backgroundColor = avatarSzin(nev);
  return kor;
}
