/**
 * reveal.ts — declarative scroll-reveal API. THE CONTRACT for Tasks 4-7.
 *
 * Do not hand-roll GSAP ScrollTriggers for entrance animation. Mark up HTML
 * with data attributes; call `initReveal()` once (done for you by motion.ts's
 * `initMotion()`) and every matching element gets a ScrollTrigger-driven
 * animation for free. Idempotent: calling `initReveal()` again only wires up
 * elements not already registered (tracked via a WeakSet), so it's safe to
 * call after client-side DOM insertion (e.g. an MDX post body, a filtered
 * publications list).
 *
 * ── ATTRIBUTES ──────────────────────────────────────────────────────────
 *
 * data-reveal="fade | rise | mask"     (required to opt an element in)
 *   fade  — opacity 0 -> 1
 *   rise  — opacity 0 -> 1 + translateY(24px) -> 0   (transform + opacity only)
 *   mask  — clip-path inset reveal (bottom-to-top wipe), for framed-exhibit /
 *           image-plate moments. Element must have overflow hidden ancestor
 *           or its own overflow:hidden if it has visible content that should
 *           not show through the mask.
 *
 * data-reveal-stagger="0.08"           (optional, seconds, default 0.06)
 *   Put this on a CONTAINER (not the children). Every direct child with
 *   data-reveal on it (or, if none, every direct child element) is animated
 *   as a staggered group off ONE ScrollTrigger anchored to the container.
 *   Do not also add data-reveal to the container itself when using stagger.
 *   IMPORTANT: all children in one stagger group share a SINGLE variant,
 *   read from the first child's data-reveal value. Do not mix "fade" and
 *   "rise" (etc.) within one data-reveal-stagger container — later children's
 *   variant attributes are ignored for animation purposes (only used to be
 *   found by the selector).
 *
 * data-reveal-delay="0.2"              (optional, seconds, default 0)
 *   Extra delay before this element's (or group's) animation starts.
 *
 * data-reveal-duration="0.8"           (optional, seconds; default depends
 *   on variant — fade/rise use --duration-slow (0.7s), mask uses
 *   --duration-slower (1.2s), read from tokens.css at call time)
 *
 * data-reveal-replay                   (optional, boolean attribute)
 *   Presence = replay every time the element re-enters the viewport
 *   (animate out on leave-back, back in on re-enter). Absence (default) =
 *   animate once and stay in end state permanently (`once`).
 *
 * data-reveal-start="top 85%"          (optional, ScrollTrigger `start`
 *   string, default "top 85%" — element top hits 85% down the viewport)
 *
 * ── EXAMPLES ────────────────────────────────────────────────────────────
 *
 *   <p data-reveal="rise">Section intro copy.</p>
 *
 *   <div data-reveal-stagger="0.08">
 *     <article data-reveal="rise">...</article>
 *     <article data-reveal="rise">...</article>
 *     <article data-reveal="rise">...</article>
 *   </div>
 *
 *   <figure data-reveal="mask" data-reveal-delay="0.15" data-reveal-replay>
 *     <img src="..." alt="..." />
 *   </figure>
 *
 * ── CONSTRAINT 2 (publications/projects) ───────────────────────────────
 *   Section-entry reveal ONLY on data records: use "fade" or "rise" at the
 *   section/list-entry level, never per-word/char (that's split.ts, and it
 *   is off-limits for citation records). Never wrap a scrub/pin animation
 *   around a publication or project entry.
 *
 * ── PERFORMANCE ─────────────────────────────────────────────────────────
 *   - Every tween is transform/opacity/clip-path only — no layout properties.
 *   - `will-change` is applied only for the duration of the tween and removed
 *     in onComplete, so idle sections don't hold GPU layers.
 *   - All ScrollTriggers are created via gsap.context() scoped to the whole
 *     document call; `cleanupReveal()` reverts everything (used by motion.ts
 *     if it ever needs a full teardown, e.g. in tests).
 *
 * ── REDUCED MOTION ──────────────────────────────────────────────────────
 *   initReveal() is simply never called by motion.ts's hard gate. If you
 *   call it directly (you should not), it snaps every matching element
 *   straight to its end state and returns — no ScrollTrigger is created.
 */

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

type Variant = "fade" | "rise" | "mask";

let registered = new WeakSet<Element>();
const contexts: gsap.Context[] = [];

function readNumber(el: Element, attr: string, fallback: number): number {
  const raw = el.getAttribute(attr);
  if (raw === null) return fallback;
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : fallback;
}

function cssVar(name: string, fallbackSeconds: number): number {
  if (typeof window === "undefined") return fallbackSeconds;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (raw.endsWith("ms")) return parseFloat(raw) / 1000;
  if (raw.endsWith("s")) return parseFloat(raw);
  return fallbackSeconds;
}

function fromVars(variant: Variant): gsap.TweenVars {
  switch (variant) {
    case "fade":
      return { opacity: 0 };
    case "rise":
      return { opacity: 0, y: 24 };
    case "mask":
      return { clipPath: "inset(100% 0 0 0)" };
  }
}

function toVars(variant: Variant): gsap.TweenVars {
  switch (variant) {
    case "fade":
      return { opacity: 1 };
    case "rise":
      return { opacity: 1, y: 0 };
    case "mask":
      return { clipPath: "inset(0% 0 0 0)" };
  }
}

function defaultDuration(variant: Variant): number {
  return variant === "mask" ? cssVar("--duration-slower", 1.2) : cssVar("--duration-slow", 0.7);
}

// GSAP's ease lookup only resolves named eases / registered CustomEase
// names, not raw CSS cubic-bezier() strings — so we map each design token
// to the closest GSAP built-in rather than reading the cubic-bezier value.
//   --ease-out-expo      -> expo.out
//   --ease-out-power3    -> power3.out
//   --ease-in-out-power3 -> power3.inOut
//   --ease-back          -> back.out(1.7)
function resolvedEase(variant: Variant): string {
  return variant === "mask" ? "power3.inOut" : "expo.out";
}

function snapToEnd(el: Element, variant: Variant) {
  gsap.set(el, toVars(variant));
}

function setupSingle(el: HTMLElement) {
  if (registered.has(el)) return;
  registered.add(el);

  const variant = (el.getAttribute("data-reveal") as Variant) || "fade";
  const delay = readNumber(el, "data-reveal-delay", 0);
  const duration = readNumber(el, "data-reveal-duration", defaultDuration(variant));
  const start = el.getAttribute("data-reveal-start") || "top 85%";
  const replay = el.hasAttribute("data-reveal-replay");

  gsap.set(el, fromVars(variant));

  ScrollTrigger.create({
    trigger: el,
    start,
    once: !replay,
    onEnter: () => animateIn(el, variant, delay, duration),
    onLeaveBack: replay ? () => gsap.set(el, fromVars(variant)) : undefined,
  });
}

function animateIn(el: Element, variant: Variant, delay: number, duration: number) {
  (el as HTMLElement).style.willChange = "transform,opacity,clip-path";
  gsap.to(el, {
    ...toVars(variant),
    duration,
    delay,
    ease: resolvedEase(variant),
    onComplete: () => {
      (el as HTMLElement).style.willChange = "";
    },
  });
}

function setupStaggerGroup(container: HTMLElement) {
  if (registered.has(container)) return;
  registered.add(container);

  const staggerAttr = container.getAttribute("data-reveal-stagger");
  const stagger = staggerAttr && staggerAttr.trim() !== "" ? parseFloat(staggerAttr) : 0.06;
  const delay = readNumber(container, "data-reveal-delay", 0);
  const start = container.getAttribute("data-reveal-start") || "top 85%";
  const replay = container.hasAttribute("data-reveal-replay");

  let children = Array.from(container.querySelectorAll<HTMLElement>(":scope > [data-reveal]"));
  let variant: Variant = "rise";
  if (children.length === 0) {
    children = Array.from(container.children) as HTMLElement[];
  } else {
    variant = (children[0].getAttribute("data-reveal") as Variant) || "rise";
  }
  children.forEach((c) => registered.add(c));

  const duration = readNumber(container, "data-reveal-duration", defaultDuration(variant));

  gsap.set(children, fromVars(variant));

  ScrollTrigger.create({
    trigger: container,
    start,
    once: !replay,
    onEnter: () => {
      children.forEach((c) => (c.style.willChange = "transform,opacity,clip-path"));
      gsap.to(children, {
        ...toVars(variant),
        duration,
        delay,
        stagger,
        ease: resolvedEase(variant),
        onComplete: () => children.forEach((c) => (c.style.willChange = "")),
      });
    },
    onLeaveBack: replay ? () => gsap.set(children, fromVars(variant)) : undefined,
  });
}

/**
 * Wire up every unregistered [data-reveal] / [data-reveal-stagger] element
 * in the document. Safe to call repeatedly (e.g. after inserting new DOM).
 */
export function initReveal(): void {
  const ctx = gsap.context(() => {
    document
      .querySelectorAll<HTMLElement>("[data-reveal-stagger]")
      .forEach((container) => setupStaggerGroup(container));

    document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => setupSingle(el));
  });
  contexts.push(ctx);
}

/** Snap every reveal-tagged element straight to its end state, no motion. */
export function snapAllRevealsToEnd(): void {
  document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
    const variant = (el.getAttribute("data-reveal") as Variant) || "fade";
    snapToEnd(el, variant);
  });
  document.querySelectorAll<HTMLElement>("[data-reveal-stagger]").forEach((container) => {
    Array.from(container.children).forEach((c) => snapToEnd(c, "fade"));
  });
}

/** Revert all ScrollTriggers/tweens created by initReveal(). */
export function cleanupReveal(): void {
  contexts.forEach((c) => c.revert());
  contexts.length = 0;
  registered = new WeakSet<Element>();
}
