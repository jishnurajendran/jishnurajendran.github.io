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

/**
 * Shared reduced-motion check used by every scroll-linked primitive below
 * (onScrollProgress, createPin, createSectionWipe). motion.ts's hard gate
 * only skips ITS OWN initializers (Lenis/reveal/magnetic) — ScrollTrigger
 * itself is not disabled by the OS preference, so any primitive that
 * creates a ScrollTrigger directly must self-gate or a caller who invokes
 * it outside initMotion()'s control gets live scroll-linked animation (and,
 * worse, a pre-set covering/pinned/obscured state) regardless of the
 * visitor's preference. See each primitive's own doc block for its exact
 * reduced-motion contract.
 */
function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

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
 * registerReveal(root) — SCOPED register/unregister, for Task 5's
 * client-side filter/sort list and Task 7's MDX post bodies.
 *
 * `initReveal()` (below) wires up the whole document in one un-scoped
 * `gsap.context`, and `cleanupReveal()` reverts ALL of it — fine for a full
 * page teardown, wrong for "I just re-rendered my publications list and
 * want to re-wire only its reveals without touching every other section's
 * live ScrollTriggers."
 *
 * Use `registerReveal(root)` instead whenever you mutate a subtree after
 * initial load:
 *
 *   import { registerReveal } from "../scripts/motion/reveal";
 *
 *   function renderFilteredList(container: HTMLElement) {
 *     handle?.destroy();               // undo the PREVIOUS render's reveals
 *     container.innerHTML = renderItems(...);
 *     handle = registerReveal(container);
 *   }
 *
 * Returns `{ destroy() }` — reverts only the ScrollTriggers/tweens created
 * for elements inside `root` (root itself is included if it carries
 * data-reveal/-stagger). Safe to call `destroy()` more than once.
 */
export function registerReveal(root: ParentNode = document): { destroy: () => void } {
  const ctx = gsap.context(() => {
    const scopeRoot = root as Element | Document;
    const staggerSelector = "[data-reveal-stagger]";
    const revealSelector = "[data-reveal]";

    const staggerEls =
      "matches" in scopeRoot && (scopeRoot as Element).matches?.(staggerSelector)
        ? [scopeRoot as unknown as HTMLElement, ...Array.from(scopeRoot.querySelectorAll<HTMLElement>(staggerSelector))]
        : Array.from(scopeRoot.querySelectorAll<HTMLElement>(staggerSelector));
    staggerEls.forEach((container) => setupStaggerGroup(container));

    const revealEls =
      "matches" in scopeRoot && (scopeRoot as Element).matches?.(revealSelector)
        ? [scopeRoot as unknown as HTMLElement, ...Array.from(scopeRoot.querySelectorAll<HTMLElement>(revealSelector))]
        : Array.from(scopeRoot.querySelectorAll<HTMLElement>(revealSelector));
    revealEls.forEach((el) => setupSingle(el));
  });

  contexts.push(ctx);
  let destroyed = false;
  return {
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      ctx.revert();
      const i = contexts.indexOf(ctx);
      if (i !== -1) contexts.splice(i, 1);
    },
  };
}

/**
 * Wire up every unregistered [data-reveal] / [data-reveal-stagger] element
 * in the document. Safe to call repeatedly (e.g. after inserting new DOM).
 * Equivalent to `registerReveal(document)` with the return value discarded
 * — use `registerReveal()` directly if you need scoped teardown later.
 */
export function initReveal(): void {
  registerReveal(document);
}

/** Snap every reveal-tagged element straight to its end state, no motion. */
export function snapAllRevealsToEnd(): void {
  document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
    const variant = (el.getAttribute("data-reveal") as Variant) || "fade";
    snapToEnd(el, variant);
  });
  document.querySelectorAll<HTMLElement>("[data-reveal-stagger]").forEach((container) => {
    Array.from(container.children).forEach((c) => {
      const variant = (c.getAttribute("data-reveal") as Variant) || "fade";
      snapToEnd(c, variant);
    });
  });
}

/** Revert all ScrollTriggers/tweens created by initReveal(). */
export function cleanupReveal(): void {
  contexts.forEach((c) => c.revert());
  contexts.length = 0;
  registered = new WeakSet<Element>();
}

/* ══════════════════════════════════════════════════════════════════════
 * onScrollProgress(el, callback, opts?) — element-scoped scroll progress
 * ══════════════════════════════════════════════════════════════════════
 *
 * `getScrollProgress()` in lenis.ts gives document-level 0..1. This gives
 * 0..1 progress of ONE element's scroll-through, for anything driven by
 * "how far has the viewer scrolled through this specific section" — a
 * shader uniform (Task 4's hero), a reading-progress bar (Task 7), a
 * scroll-linked counter, etc.
 *
 *   import { onScrollProgress } from "../scripts/motion/reveal";
 *
 *   const handle = onScrollProgress(heroEl, (progress) => {
 *     material.uniforms.uScroll.value = progress; // 0 at start, 1 at end
 *   });
 *   // later: handle.kill();
 *
 *   // Reading-progress indicator over an <article>:
 *   onScrollProgress(articleEl, (p) => { bar.style.transform = `scaleX(${p})`; },
 *     { start: "top top", end: "bottom bottom" });
 *
 * opts.start / opts.end — ScrollTrigger start/end strings.
 *   Default: "top bottom" / "bottom top" (progress 0 when el's top enters
 *   the viewport bottom, progress 1 when el's bottom exits the viewport
 *   top — i.e. progress across the element's full transit through the
 *   viewport; good for hero/shader uniforms).
 *   For a reading indicator that should read 0 at the top of the article
 *   and 1 at its end (not "fully scrolled past"), pass
 *   `{ start: "top top", end: "bottom bottom" }` as shown above.
 *
 * Returns `{ kill() }` — always call it on unmount/cleanup (e.g. when a
 * blog post's article element is removed from the DOM on client-side nav).
 * This is a raw `scrub` ScrollTrigger, not tied into reveal.ts's `contexts`
 * array, precisely so per-element consumers own their own lifecycle.
 *
 * REDUCED MOTION (self-gated — callers need no branching):
 *   No scrub ScrollTrigger is created. Instead `callback(1)` is invoked
 *   ONCE, synchronously, before returning — i.e. consumers are told "fully
 *   scrolled through" immediately. Chosen over "never invoke" because both
 *   known consumers want a completed, static end-state under reduced
 *   motion, matching Constraint 3's "set all elements to their end state":
 *   Task 4's shader uniform should render its fully-evolved frame (not
 *   frozen at the t=0 field), and Task 7's reading-progress bar should show
 *   a full bar (not an empty one implying "you haven't started"), consistent
 *   with how `data-reveal` elements snap straight to their visible end
 *   state. `kill()` on the returned handle is a no-op (nothing was created).
 */
export function onScrollProgress(
  el: Element,
  callback: (progress: number) => void,
  opts: { start?: string; end?: string } = {}
): { kill: () => void } {
  if (prefersReducedMotion()) {
    callback(1);
    return { kill: () => {} };
  }
  const st = ScrollTrigger.create({
    trigger: el,
    start: opts.start ?? "top bottom",
    end: opts.end ?? "bottom top",
    scrub: true,
    onUpdate: (self) => callback(self.progress),
  });
  return { kill: () => st.kill() };
}

/* ══════════════════════════════════════════════════════════════════════
 * createPin(el, opts?) — shared pin primitive
 * ══════════════════════════════════════════════════════════════════════
 *
 * Thin, documented wrapper over `ScrollTrigger.create({ pin: true })` so a
 * second, divergent pinning pattern doesn't appear across Tasks 4/6/7.
 *
 *   import { createPin } from "../scripts/motion/reveal";
 *
 *   const pinned = createPin(sectionEl, { end: "+=150%", scrub: true });
 *   // ... section content animates while pinned, driven by pinned.scrollTrigger
 *   // on unmount / page teardown:
 *   pinned.kill();
 *
 * opts.start          default "top top"
 * opts.end            default "+=100%" (pin for one viewport height of scroll)
 * opts.scrub          default false — pass `true` or a number of seconds to
 *                     tie an accompanying timeline's progress to scroll
 *                     instead of a plain hold-in-place pin
 * opts.pinSpacing     default true — ScrollTrigger inserts spacer space so
 *                     layout doesn't jump; set false only if you are
 *                     managing the space yourself
 *
 * Returns `{ scrollTrigger, kill() }`. `scrollTrigger` is the raw
 * ScrollTrigger instance — attach a timeline via
 * `gsap.timeline({ scrollTrigger: pinned.scrollTrigger })` if you need the
 * pinned duration to drive an animation, or read `.progress` in an
 * `onUpdate` you register yourself with `ScrollTrigger.create` sharing the
 * same trigger element. `kill()` unpins and removes the spacer.
 *
 * Not tracked in reveal.ts's shared `contexts` array — pins are typically
 * one per hero/section and owned by the component that creates them.
 *
 * REDUCED MOTION (self-gated — callers need no branching):
 *   No ScrollTrigger is created and `el` is never pinned — content flows
 *   normally in the document, exactly as if `createPin()` had never been
 *   called. `scrollTrigger` is `null` on the returned handle; `kill()` is a
 *   no-op. A reduced-motion visitor gets ordinary static layout, not a
 *   section frozen mid-scroll or a leftover pin spacer with nothing to fill it.
 */
export function createPin(
  el: Element,
  opts: { start?: string; end?: string; scrub?: boolean | number; pinSpacing?: boolean } = {}
): { scrollTrigger: ScrollTrigger | null; kill: () => void } {
  if (prefersReducedMotion()) {
    return { scrollTrigger: null, kill: () => {} };
  }
  const st = ScrollTrigger.create({
    trigger: el,
    start: opts.start ?? "top top",
    end: opts.end ?? "+=100%",
    pin: true,
    scrub: opts.scrub ?? false,
    pinSpacing: opts.pinSpacing ?? true,
  });
  return { scrollTrigger: st, kill: () => st.kill() };
}

/* ══════════════════════════════════════════════════════════════════════
 * createSectionWipe(el, opts?) — cross-section wipe transition
 * ══════════════════════════════════════════════════════════════════════
 *
 * `data-reveal="mask"` clip-paths ONE element's own content into view; it
 * is not a transition BETWEEN sections. This is: an opaque plate (colored
 * from tokens only — `--ink` / `--cream` / `--color-overlay` /
 * `--color-surface`) is laid over `el`, then wiped away (or in) as `el`
 * enters, for the "framed exhibit" / layered cream-ink wipe effect Task 6's
 * brief calls for between sections.
 *
 *   import { createSectionWipe } from "../scripts/motion/reveal";
 *
 *   // Cream plate wipes away to reveal an ink-on-cream section underneath:
 *   createSectionWipe(sectionEl, { color: "cream", direction: "out" });
 *
 *   // Ink plate wipes IN over the previous section before this one settles
 *   // (e.g. a transitional beat between two exhibits):
 *   createSectionWipe(sectionEl, { color: "ink", direction: "in" });
 *
 * opts.color      "ink" | "cream" | "overlay" | "surface"   default "cream"
 *                 Maps to var(--ink) / var(--cream) / var(--color-overlay) /
 *                 var(--color-surface) — no other color is ever used.
 * opts.direction  "out" (plate covers el, then wipes away — default,
 *                 reveals el) | "in" (plate starts hidden, wipes across to
 *                 cover el — use for a transitional beat, then remove it
 *                 yourself or chain another createSectionWipe with
 *                 direction "out").
 * opts.start      ScrollTrigger start string, default "top 80%".
 * opts.once       default true (one-shot entrance transition); pass false
 *                 to replay on every re-entry (matches reveal.ts's
 *                 data-reveal-replay semantics).
 *
 * Implementation: appends one `position:absolute; inset:0` plate `<div>`
 * to `el` (which is given `position: relative` if it has no positioning
 * context — set explicitly beforehand if that default is wrong for your
 * layout), animates its `scaleY` (transform only, transform-origin set per
 * direction) via a single ScrollTrigger, and removes the plate from the DOM
 * in `onComplete` for the one-shot ("out"/once) case so it doesn't sit in
 * the accessibility tree or hit-test order. Returns `{ kill() }` to tear
 * down early (removes the ScrollTrigger and the plate immediately).
 *
 * REDUCED MOTION (self-gated — callers need no branching): this is the
 * most dangerous of the three primitives to get wrong, because with the
 * default `direction: "out"` the plate is set to fully covering (`scaleY:
 * 1`) at CREATION time, before any scroll — a reduced-motion visitor would
 * otherwise see `el`'s content sitting behind an opaque plate until a
 * ScrollTrigger onEnter that native scrolling may or may not trigger
 * promptly. So: no plate is ever created and no ScrollTrigger is created.
 * `el`'s real content is left exactly as authored — fully visible,
 * unobscured, unpinned. `kill()` on the returned handle is a no-op.
 */
export function createSectionWipe(
  el: HTMLElement,
  opts: {
    color?: "ink" | "cream" | "overlay" | "surface";
    direction?: "in" | "out";
    start?: string;
    once?: boolean;
  } = {}
): { kill: () => void } {
  if (prefersReducedMotion()) {
    return { kill: () => {} };
  }
  const colorVar =
    opts.color === "ink"
      ? "var(--ink)"
      : opts.color === "overlay"
        ? "var(--color-overlay)"
        : opts.color === "surface"
          ? "var(--color-surface)"
          : "var(--cream)";
  const direction = opts.direction ?? "out";
  const once = opts.once ?? true;

  if (getComputedStyle(el).position === "static") {
    el.style.position = "relative";
  }

  const plate = document.createElement("div");
  plate.setAttribute("aria-hidden", "true");
  plate.style.cssText = `position:absolute;inset:0;background:${colorVar};pointer-events:none;z-index:var(--z-overlay);transform-origin:${
    direction === "out" ? "bottom" : "top"
  };will-change:transform;`;
  el.appendChild(plate);
  gsap.set(plate, { scaleY: direction === "out" ? 1 : 0 });

  const st = ScrollTrigger.create({
    trigger: el,
    start: opts.start ?? "top 80%",
    once,
    onEnter: () => {
      gsap.to(plate, {
        scaleY: direction === "out" ? 0 : 1,
        duration: cssVar("--duration-slower", 1.2),
        ease: "power3.inOut",
        onComplete: () => {
          plate.style.willChange = "";
          if (direction === "out" && once) plate.remove();
        },
      });
    },
    onLeaveBack:
      !once
        ? () => gsap.set(plate, { scaleY: direction === "out" ? 1 : 0 })
        : undefined,
  });

  return {
    kill: () => {
      st.kill();
      plate.remove();
    },
  };
}
