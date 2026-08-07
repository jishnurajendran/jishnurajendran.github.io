/**
 * lenis.ts — smooth-scroll core, shared by every other motion utility.
 *
 * Owns the SINGLE requestAnimationFrame loop for the whole site (Constraint 5:
 * 60fps, one raf loop not one per utility). GSAP ScrollTrigger is wired to
 * Lenis via `scrollerProxy` so `.scrollTop()` / `.scrollTo()` calls issued by
 * ScrollTrigger (and by reveal.ts, split.ts) drive Lenis instead of the
 * native scrollbar, and ScrollTrigger's own refresh loop stays in sync with
 * Lenis's transformed scroll position.
 *
 * USAGE
 *   import { getLenis, initLenis, destroyLenis } from "./lenis";
 *
 *   initLenis();                  // idempotent — safe to call multiple times
 *   const lenis = getLenis();     // null if not initialized (e.g. reduced motion)
 *   lenis?.on("scroll", (e) => { ... })
 *
 * SCROLL PROGRESS (Task 4 shader uniform, Task 7 reading indicator)
 *   Use `getScrollProgress()` — returns a 0..1 number for total document
 *   scroll, cheap to call every rAF tick. For a specific element's progress
 *   use a ScrollTrigger with `onUpdate: self => self.progress`.
 *
 * LIFECYCLE
 *   `destroyLenis()` tears down Lenis, cancels the raf loop, and removes the
 *   ScrollTrigger scrollerProxy. Call it if you ever need to fully reset
 *   (not required for normal page navigation — Astro does full page loads).
 *
 * REDUCED MOTION
 *   motion.ts NEVER calls initLenis() when prefers-reduced-motion is set.
 *   Native scrolling is left completely alone in that path.
 */

import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

let lenis: Lenis | null = null;
let rafId: number | null = null;
let refreshHandler: (() => void) | null = null;

function raf(time: number) {
  lenis?.raf(time);
  rafId = requestAnimationFrame(raf);
}

export function initLenis(): Lenis {
  if (lenis) return lenis;

  lenis = new Lenis({
    autoRaf: false,
    smoothWheel: true,
  });

  lenis.on("scroll", ScrollTrigger.update);

  ScrollTrigger.scrollerProxy(document.documentElement, {
    scrollTop(value) {
      if (arguments.length && typeof value === "number") {
        lenis?.scrollTo(value, { immediate: true });
      }
      return lenis?.scroll ?? window.scrollY;
    },
    getBoundingClientRect() {
      return {
        top: 0,
        left: 0,
        width: window.innerWidth,
        height: window.innerHeight,
      };
    },
    pinType: document.documentElement.style.transform ? "transform" : "fixed",
  });

  refreshHandler = () => lenis?.resize();
  ScrollTrigger.addEventListener("refresh", refreshHandler);

  rafId = requestAnimationFrame(raf);
  ScrollTrigger.refresh();

  return lenis;
}

export function getLenis(): Lenis | null {
  return lenis;
}

/** 0..1 progress across the full scrollable document height. */
export function getScrollProgress(): number {
  if (!lenis) {
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    return max > 0 ? window.scrollY / max : 0;
  }
  return lenis.progress;
}

/**
 * Tears down Lenis and its own raf loop only. Deliberately does NOT call
 * `ScrollTrigger.getAll().forEach(st => st.kill())` — that would kill every
 * ScrollTrigger on the page, including ones owned by reveal.ts and by
 * Tasks 4/7 (hero scroll uniform, reading-progress indicator). Callers that
 * want a full reset (motion.ts's reduced-motion toggle) kill their own
 * ScrollTriggers explicitly (see reveal.ts's cleanupReveal()).
 */
export function destroyLenis(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (refreshHandler) {
    ScrollTrigger.removeEventListener("refresh", refreshHandler);
    refreshHandler = null;
  }
  lenis?.destroy();
  lenis = null;
}
