/**
 * split.ts — SplitType wrapper for char/word/line kinetic-typography reveals.
 *
 * Global Constraint 2 reminder: NEVER use this on publications/projects/data
 * records. Legitimate uses per PLAN.md: hero name/roles (Task 4), the 13
 * expertise items marquee (Task 6). When in doubt, use reveal.ts instead.
 *
 * ── ACCESSIBILITY (the reason this file exists instead of raw SplitType) ──
 *   SplitType wraps every char/word/line in its own <span>, which means a
 *   screen reader would otherwise announce a heading letter-by-letter or
 *   word-by-word ("Q... u... a... n... t... u... m...") — unacceptable.
 *   This wrapper:
 *     1. Reads the ORIGINAL text content before splitting.
 *     2. Sets `aria-label="<original text>"` on the container element.
 *     3. Sets `aria-hidden="true"` on the container's generated split root
 *        so the whole visual subtree is invisible to assistive tech, while
 *        the aria-label supplies the accessible name.
 *     4. `cleanup()` calls SplitType.revert() to restore the exact original
 *        DOM, then removes the aria attributes it added.
 *
 * ── USAGE ──────────────────────────────────────────────────────────────
 *   import { splitText } from "./split";
 *
 *   const split = splitText(headingEl, { type: "chars" });
 *   gsap.from(split.chars, { yPercent: 110, stagger: 0.02, duration: 0.6 });
 *   // later, e.g. on route change or component unmount:
 *   split.cleanup();
 *
 *   splitText(el, { type: "words" })   -> { words, cleanup }
 *   splitText(el, { type: "lines" })   -> { lines, cleanup }
 *   splitText(el, { type: "chars" })   -> { chars, cleanup } (also words/lines
 *                                          arrays populated, SplitType always
 *                                          builds the full hierarchy)
 *
 * VERIFY: after calling splitText(), `el.getAttribute('aria-label')` equals
 * the original innerText, and `document.body.textContent` still contains
 * the original words (i.e. nothing was deleted, only marked aria-hidden).
 * An accessibility tree inspection (e.g. Chrome DevTools "Accessibility"
 * pane) on the heading must show its accessible name as the plain sentence,
 * not per-character nodes.
 *
 * ── NESTED MARKUP GUARD ────────────────────────────────────────────────
 *   SplitType only understands text nodes; splitting an element that
 *   contains other ELEMENT children (a <a> link, an <em>, a <strong>, an
 *   inline <code>, ...) mangles that markup — SplitType's char/word spans
 *   get interleaved with or torn through the nested tag, which for a link
 *   can silently break the href's clickable area or hit-test region.
 *
 *   splitText() checks for this BEFORE calling SplitType: if `el` contains
 *   any child that is not a plain Text node, it does NOT split. It logs
 *   `console.warn("[split.ts] ...")` naming the offending element and
 *   returns a no-op result (`chars`/`words`/`lines` are empty arrays,
 *   `cleanup()` is a no-op) so calling code doesn't crash — but callers
 *   should not rely on that fallback for anything visual; treat the
 *   warning as a signal to either strip the nested markup before calling
 *   splitText() (e.g. split the plain heading, keep the link elsewhere)
 *   or accept that this specific heading cannot be character/word split.
 *   See the `/styleguide` "split.ts — nested markup" demo for the exact
 *   case (a heading containing an `<a>`) and its console warning.
 */

import SplitType from "split-type";

export interface SplitResult {
  chars: HTMLElement[];
  words: HTMLElement[];
  lines: HTMLElement[];
  cleanup: () => void;
}

export type SplitKind = "chars" | "words" | "lines";

function hasNestedElements(el: HTMLElement): boolean {
  return Array.from(el.childNodes).some((node) => node.nodeType === Node.ELEMENT_NODE);
}

export function splitText(el: HTMLElement, opts: { type?: SplitKind | SplitKind[] } = {}): SplitResult {
  if (hasNestedElements(el)) {
    console.warn(
      `[split.ts] refusing to split <${el.tagName.toLowerCase()}> (${
        el.id ? "#" + el.id : el.className ? "." + el.className.toString().split(" ")[0] : "no id/class"
      }): it contains nested element markup (a link, <em>, <strong>, etc.). ` +
        "SplitType would tear through that markup and can break a link's clickable area. " +
        "Strip the nested markup before calling splitText(), or don't split this heading. See split.ts's header comment."
    );
    return { chars: [], words: [], lines: [], cleanup: () => {} };
  }

  const originalText = el.textContent ?? "";
  const hadAriaHidden = el.hasAttribute("aria-hidden");
  const hadAriaLabel = el.getAttribute("aria-label");

  el.setAttribute("aria-label", originalText);

  const types = opts.type ?? ["chars", "words", "lines"];
  const instance = new SplitType(el, { types });

  // The split content lives inside `el` itself (SplitType mutates in place).
  // Hide the whole visual subtree from assistive tech; aria-label above
  // supplies the accessible name instead.
  el.setAttribute("aria-hidden", "true");

  const cleanup = () => {
    instance.revert();
    if (hadAriaLabel !== null) {
      el.setAttribute("aria-label", hadAriaLabel);
    } else {
      el.removeAttribute("aria-label");
    }
    if (!hadAriaHidden) {
      el.removeAttribute("aria-hidden");
    }
  };

  return {
    chars: (instance.chars ?? []) as HTMLElement[],
    words: (instance.words ?? []) as HTMLElement[],
    lines: (instance.lines ?? []) as HTMLElement[],
    cleanup,
  };
}
