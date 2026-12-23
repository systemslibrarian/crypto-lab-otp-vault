import { el } from "./dom.ts";

// The exhibit strip: one jump link per exhibit, then the Challenge. Each number is the one the
// panel's own heading carries (2b included), so "Panel 3" in the text is cell 03 here.
const EXHIBITS: readonly (readonly [number: string, title: string, targetId: string])[] = [
  ["01", "One-Time Pad", "panel-otp"],
  ["02", "Perfect secrecy", "panel-secrecy"],
  ["02b", "Limits of perfect secrecy", "panel-limits"],
  ["03", "Two-time pad", "panel-ttp"],
  ["04", "Keystream reuse in real ciphers", "panel-keystream"],
  ["05", "Import two ciphertexts", "panel-import"],
  ["06", "Challenge", "challenge"],
];

export function exhibitStrip(): HTMLElement {
  return el("nav", { class: "exhibit-strip", "aria-label": "Exhibits" }, [
    el("ol", { role: "list" }, EXHIBITS.map(([number, title, targetId]) =>
      el("li", {}, [
        el("a", { class: "exhibit-strip-item", href: `#${targetId}` }, [
          el("span", { class: "exhibit-strip-num", "aria-hidden": "true", text: number }),
          ` ${title}`,
        ]),
      ]))),
  ]);
}

/**
 * The strip underlines the exhibit being read: the last one whose top has passed just under the
 * sticky top bar, where a strip link lands it (scroll-margin-top is 5rem).
 */
export function trackExhibitStrip(): void {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(".exhibit-strip-item"));
  const targets = links.map((link) => document.getElementById(link.hash.slice(1)));
  let frame = 0;
  const update = (): void => {
    frame = 0;
    let current = -1;
    targets.forEach((target, index) => {
      if (target && target.getBoundingClientRect().top <= 96) current = index;
    });
    links.forEach((link, index) => {
      if (index === current) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  };
  const schedule = (): void => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  update();
}
