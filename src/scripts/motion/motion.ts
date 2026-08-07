/**
 * motion.ts — single entry point for the motion system.
 *
 * USAGE (once, from a page-level <script> or a small Base.astro inline
 * module — Task 3 does not wire this into Base.astro itself, that's for
 * whichever task adds page scripts; every later task should nonetheless
 * call this and nothing else to bring motion up):
 *
 *   import { initMotion } from "../scripts/motion/motion";
 *   initMotion();
 *
 * HARD GATE — Global Constraint 3
 *   If `matchMedia('(prefers-reduced-motion: reduce)').matches`, this
 *   function:
 *     1. Snaps every [data-reveal] element to its animated-in end state
 *        (via reveal.ts's snapAllRevealsToEnd — pure gsap.set, no timeline).
 *     2. Returns immediately.
 *   It does NOT import/construct Lenis, does NOT call ScrollTrigger.create,
 *   does NOT call SplitType, does NOT init the magnetic cursor pull.
 *   (Cursor.astro's own inline script independently no-ops under reduced
 *   motion / coarse pointer — see that file — so nothing to do here for it.)
 *   Net effect: a reduced-motion visitor sees the fully laid-out, fully
 *   readable static page with every section already visible, native browser
 *   scrolling, default OS cursor, and zero animation. Nothing is hidden or
 *   waiting on a scroll trigger that will never fire.
 *
 * MID-SESSION OS TOGGLE
 *   Listens for `change` on the media query. If the user flips OS reduced-
 *   motion ON mid-session, we tear down Lenis/ScrollTrigger/magnetic and
 *   snap reveals to end state (cheap, no reload). If flipped OFF, we do NOT
 *   retroactively enable motion for elements already revealed (nothing to
 *   reverse — they're already visible) but DO bring Lenis back up for
 *   subsequent scrolling, so smooth scroll resumes without a full reload.
 *
 * WHAT THIS INITIALIZES (non-reduced-motion path, in order)
 *   1. Lenis smooth scroll + ScrollTrigger scrollerProxy   (lenis.ts)
 *   2. Declarative scroll reveals                          (reveal.ts)
 *   3. Magnetic proximity pulls                             (magnetic.ts)
 *   Split-text (split.ts) is intentionally NOT auto-run here: it has no
 *   generic selector contract (callers choose which heading + which grain
 *   chars/words/lines), so each consumer (Task 4 hero, Task 6 marquee)
 *   calls `splitText()` directly wherever it builds that element.
 */

import { initLenis, destroyLenis } from "./lenis";
import { initReveal, snapAllRevealsToEnd, cleanupReveal } from "./reveal";
import { initMagnetic, destroyMagnetic } from "./magnetic";

let started = false;
let mq: MediaQueryList | null = null;

function startMotion(): void {
  if (started) return;
  started = true;
  initLenis();
  initReveal();
  initMagnetic();
}

function stopMotion(): void {
  if (!started) return;
  started = false;
  destroyMagnetic();
  cleanupReveal();
  destroyLenis();
  snapAllRevealsToEnd();
}

function handleChange(e: MediaQueryListEvent | MediaQueryList): void {
  if (e.matches) {
    stopMotion();
  } else {
    startMotion();
  }
}

export function initMotion(): void {
  mq = window.matchMedia("(prefers-reduced-motion: reduce)");

  if (mq.matches) {
    // Hard gate: no library touches the DOM/CPU beyond this plain gsap.set.
    snapAllRevealsToEnd();
  } else {
    startMotion();
  }

  mq.addEventListener("change", handleChange);
}

export function destroyMotion(): void {
  mq?.removeEventListener("change", handleChange);
  stopMotion();
}
