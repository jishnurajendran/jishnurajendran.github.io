/**
 * magnetic.ts — cursor-proximity pull for `[data-magnetic]` elements.
 *
 * USAGE
 *   <a href="/projects" data-magnetic>View projects</a>
 *   <a href="/projects" data-magnetic data-magnetic-strength="0.5">…</a>  // 0..1, default 0.35
 *
 *   import { initMagnetic } from "./magnetic";
 *   initMagnetic(); // called once by motion.ts's initMotion()
 *
 * BEHAVIOR
 *   On pointermove within a padded proximity box around the element, the
 *   element translates a fraction of the distance toward the pointer
 *   (transform only). On pointerleave (or when the pointer leaves the
 *   proximity box) it eases back to (0, 0).
 *
 * DOES NOT BREAK:
 *   - Keyboard focus/activation: no listeners are attached to focus/blur/
 *     keydown, and the element's box/hit target is never resized or moved
 *     via layout properties, only `transform`, so click targets stay where
 *     pointer users expect (a small transform offset does not relocate the
 *     hit-test box because we do not change `top`/`left`).
 *   - Pointer-type changes: uses the `pointermove`/`pointerleave` Pointer
 *     Events (not mouse-only), and resets instantly via
 *     `pointercancel` and on any `pointerdown` whose `pointerType !== "mouse"`
 *     (i.e. touch/pen taps don't leave the element stuck displaced).
 *
 * PERFORMANCE: one shared `pointermove` listener on `window`, not one per
 * element. Uses `gsap.quickTo` (transform-only, GPU-friendly) per element.
 */

import { gsap } from "gsap";

interface MagneticEntry {
  el: HTMLElement;
  strength: number;
  xTo: (v: number) => void;
  yTo: (v: number) => void;
}

let entries: MagneticEntry[] = [];
let wired = false;
let controller: AbortController | null = null;

function onPointerMove(e: PointerEvent) {
  if (e.pointerType !== "mouse") return;

  for (const entry of entries) {
    const rect = entry.el.getBoundingClientRect();
    const padding = Math.max(rect.width, rect.height) * 0.6;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const withinX = e.clientX > rect.left - padding && e.clientX < rect.right + padding;
    const withinY = e.clientY > rect.top - padding && e.clientY < rect.bottom + padding;

    if (withinX && withinY) {
      const dx = (e.clientX - cx) * entry.strength;
      const dy = (e.clientY - cy) * entry.strength;
      entry.xTo(dx);
      entry.yTo(dy);
    } else {
      entry.xTo(0);
      entry.yTo(0);
    }
  }
}

function reset(entry: MagneticEntry) {
  entry.xTo(0);
  entry.yTo(0);
}

function resetAll() {
  entries.forEach(reset);
}

export function initMagnetic(): void {
  const els = Array.from(document.querySelectorAll<HTMLElement>("[data-magnetic]"));
  controller = new AbortController();
  const { signal } = controller;

  entries = els.map((el) => {
    const strengthAttr = el.getAttribute("data-magnetic-strength");
    const strength = strengthAttr ? parseFloat(strengthAttr) : 0.35;

    const xTo = gsap.quickTo(el, "x", { duration: 0.5, ease: "power3.out" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.5, ease: "power3.out" });
    const entry: MagneticEntry = { el, strength, xTo, yTo };

    el.addEventListener("pointerleave", () => reset(entry), { signal });
    el.addEventListener("pointercancel", () => reset(entry), { signal });
    el.addEventListener(
      "pointerdown",
      (ev) => {
        if ((ev as PointerEvent).pointerType !== "mouse") reset(entry);
      },
      { signal }
    );

    return entry;
  });

  if (!wired && entries.length) {
    window.addEventListener("pointermove", onPointerMove, { passive: true, signal });
    // Reset all if the pointer type flips to touch/pen mid-session, or the
    // window loses pointer tracking (tab switch, etc.).
    window.addEventListener("blur", resetAll, { signal });
    wired = true;
  }
}

export function destroyMagnetic(): void {
  controller?.abort();
  controller = null;
  resetAll();
  entries = [];
  wired = false;
}
