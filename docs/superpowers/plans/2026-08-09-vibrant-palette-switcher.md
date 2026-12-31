# Vibrant Palette + Fast-Test Switcher Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a second ("secondary") accent token to the site's duotone color
system, define four selectable color palettes (including the new Sanzo Wada
"Madder Red & Evergreen" palette) as CSS `[data-theme]` overrides, and ship a
dev-only floating switcher so palettes can be previewed live without a
rebuild.

**Architecture:** Everything is CSS custom properties. `src/styles/tokens.css`
keeps being the single source of truth: `:root` stays the default ("current")
palette, and three `[data-theme="..."]` blocks override only the ~8 base
color variables — every derived alpha/`color-mix` token already reads those
generically, so nothing else needs duplicating. A dev-only Astro component
toggles `document.documentElement.dataset.theme` and persists the choice to
`localStorage`. No test framework exists in this repo (static Astro site,
no unit tests) — verification is `npx astro check` / `npx astro build` as a
correctness gate per task, plus a manual visual pass on `/styleguide` and
representative pages as the final task.

**Tech Stack:** Astro 7, plain CSS custom properties (no preprocessor,
no Tailwind), vanilla `<script>` in Astro components (TS syntax, compiled
by Astro/Vite — see existing `Base.astro:296-304` for the established
pattern).

---

## Note on deviation from the spec

The design spec (`docs/superpowers/specs/2026-08-09-vibrant-palette-switcher-design.md`)
described the Contact CTA button as already using `--accent`. Reading the
actual file (`src/components/editorial/Contact.astro`) shows it currently
uses neutral `--cream-40` / `--cream-10` tokens instead (the button sits on a
dark `ink`-toned section, styled in cream, not accent). Task 5 below adjusts
for this: it swaps those specific cream tokens for the new
`--accent-secondary` ones, which is the faithful implementation of the
spec's intent ("the CTA gets the secondary accent") given the real markup.

Also not specified: what `--accent-secondary` resolves to in the default
`:root` ("current") palette, since that palette predates the secondary-accent
concept. Task 1 sets `--accent-secondary: var(--accent);` at the `:root`
level, so the "current" theme (and therefore the Contact button, once wired
in Task 5) renders identically to today until a vibrant theme is active. Only
the three new `[data-theme]` blocks give the secondary accent its own color.

---

### Task 1: Add `--accent-secondary` token family to `tokens.css`

**Files:**
- Modify: `src/styles/tokens.css:1-6` (header comment), `src/styles/tokens.css:14-18` (accent + rgb), `src/styles/tokens.css:40-44` (accent alpha ramp), `src/styles/tokens.css:56-59` (accent-strong)

- [ ] **Step 1: Update the Global Constraint comment**

In `src/styles/tokens.css`, replace lines 1-6:

```css
/**
 * Design tokens — single source of truth for color, type, spacing, motion.
 * Global Constraint 1: exactly --ink, --cream, plus ONE accent token (--accent).
 * No other hardcoded color may appear anywhere else in the codebase — every
 * later task must consume tokens from here (verified visually on /styleguide).
 */
```

with:

```css
/**
 * Design tokens — single source of truth for color, type, spacing, motion.
 * Global Constraint 1: exactly --ink, --cream, plus --accent (primary,
 * general UI) and --accent-secondary (sparing CTA/highlight use only).
 * No other hardcoded color may appear anywhere else in the codebase — every
 * later task must consume tokens from here (verified visually on /styleguide).
 */
```

- [ ] **Step 2: Add `--accent-secondary` next to `--accent`**

Find lines 12-18:

```css
  --ink: #1a201c; /* Deep Charcoal Pine (Sanzo Wada #348) */
  --cream: #f5f3ec; /* Warm Soft Washi Parchment (Sanzo Wada #2) */
  --accent: #485c4b; /* Calm Muted Pine Patina (Sanzo Wada #218) — 5.85:1 on --cream */

  --ink-rgb: 26, 32, 28;
  --cream-rgb: 245, 243, 236;
  --accent-rgb: 72, 92, 75;
```

Replace with:

```css
  --ink: #1a201c; /* Deep Charcoal Pine (Sanzo Wada #348) */
  --cream: #f5f3ec; /* Warm Soft Washi Parchment (Sanzo Wada #2) */
  --accent: #485c4b; /* Calm Muted Pine Patina (Sanzo Wada #218) — 5.85:1 on --cream */
  /* Defaults to --accent in the base palette (predates the secondary-accent
   * concept). Vibrant [data-theme] blocks below give it its own color. */
  --accent-secondary: var(--accent);

  --ink-rgb: 26, 32, 28;
  --cream-rgb: 245, 243, 236;
  --accent-rgb: 72, 92, 75;
  --accent-secondary-rgb: var(--accent-rgb);
```

- [ ] **Step 3: Add the accent-secondary alpha ramp**

Find lines 40-44:

```css
  --accent-10: rgba(var(--accent-rgb), 0.1);
  --accent-20: rgba(var(--accent-rgb), 0.2);
  --accent-40: rgba(var(--accent-rgb), 0.4);
  --accent-60: rgba(var(--accent-rgb), 0.6);
  --accent-80: rgba(var(--accent-rgb), 0.8);
```

Add immediately after:

```css
  --accent-10: rgba(var(--accent-rgb), 0.1);
  --accent-20: rgba(var(--accent-rgb), 0.2);
  --accent-40: rgba(var(--accent-rgb), 0.4);
  --accent-60: rgba(var(--accent-rgb), 0.6);
  --accent-80: rgba(var(--accent-rgb), 0.8);

  --accent-secondary-10: rgba(var(--accent-secondary-rgb), 0.1);
  --accent-secondary-20: rgba(var(--accent-secondary-rgb), 0.2);
  --accent-secondary-40: rgba(var(--accent-secondary-rgb), 0.4);
  --accent-secondary-60: rgba(var(--accent-secondary-rgb), 0.6);
  --accent-secondary-80: rgba(var(--accent-secondary-rgb), 0.8);
```

- [ ] **Step 4: Add `--accent-secondary-strong` next to `--accent-strong`**

Find line 59:

```css
  --accent-strong: color-mix(in srgb, var(--accent), var(--ink) 25%);
```

Add immediately after:

```css
  --accent-strong: color-mix(in srgb, var(--accent), var(--ink) 25%);
  --accent-secondary-strong: color-mix(in srgb, var(--accent-secondary), var(--ink) 25%);
```

- [ ] **Step 5: Verify — type/template check**

Run: `npx astro check`
Expected: `0 errors, 0 warnings` (or pre-existing counts unchanged — this step only touches CSS, no `.astro`/`.ts` files, so the count must not increase).

- [ ] **Step 6: Verify — build**

Run: `npx astro build`
Expected: exits 0, no CSS parse errors mentioning `tokens.css`.

- [ ] **Step 7: Commit**

```bash
git add src/styles/tokens.css
git commit -m "feat: add accent-secondary token family for CTA/highlight use"
```

---

### Task 2: Add the four palette presets

**Files:**
- Modify: `src/styles/tokens.css` (append after the closing `}` of `:root`, i.e. after the line that was `205` before Task 1's edits)

- [ ] **Step 1: Append the preset blocks**

At the end of `src/styles/tokens.css` (after the `:root { ... }` block's
closing brace), append:

```css

/* ---------------------------------------------------------------------
 * Palette presets — previewed via the dev-only PaletteSwitcher, which
 * sets [data-theme] on <html>. "current" is just the :root above (no
 * override needed). Each block only overrides the base color vars;
 * every derived alpha/color-mix token recomputes from them automatically.
 * vibrant-* source: Sanzo Wada, "A Dictionary of Color Combinations"
 * (1933), plate "Madder Red & Evergreen" (Akane/Tokiwa), digitized at
 * colorcombinations.org (CC-BY-4.0).
 * ------------------------------------------------------------------- */

[data-theme="vibrant-green"] {
  --ink: #2b2b2b; /* Sumi (墨) — ink black */
  --cream: #eae1cc; /* Suna-iro (砂色) — sand */
  --accent: #344e3d; /* Tokiwa (常磐) — evergreen, everyday accent */
  --accent-secondary: #b23b3b; /* Akane (茜) — madder red, sparing CTA accent */

  --ink-rgb: 43, 43, 43;
  --cream-rgb: 234, 225, 204;
  --accent-rgb: 52, 78, 61;
  --accent-secondary-rgb: 178, 59, 59;
}

[data-theme="vibrant-red"] {
  --ink: #2b2b2b;
  --cream: #eae1cc;
  --accent: #b23b3b; /* Akane — everyday accent, bolder/warmer */
  --accent-secondary: #344e3d; /* Tokiwa — sparing CTA accent */

  --ink-rgb: 43, 43, 43;
  --cream-rgb: 234, 225, 204;
  --accent-rgb: 178, 59, 59;
  --accent-secondary-rgb: 52, 78, 61;
}

[data-theme="vibrant-muted"] {
  --ink: #2b2b2b;
  --cream: #eae1cc;
  /* Both accents pre-mixed 18% toward --ink (linear sRGB blend, same
   * math as color-mix(in srgb, ...) — precomputed so the flat hex and
   * the *-rgb triplet used by the alpha ramp stay exactly in sync). */
  --accent: #324838;
  --accent-secondary: #9a3838;

  --ink-rgb: 43, 43, 43;
  --cream-rgb: 234, 225, 204;
  --accent-rgb: 50, 72, 58;
  --accent-secondary-rgb: 154, 56, 56;
}
```

- [ ] **Step 2: Verify — build**

Run: `npx astro build`
Expected: exits 0, no CSS parse errors.

- [ ] **Step 3: Commit**

```bash
git add src/styles/tokens.css
git commit -m "feat: add vibrant-green, vibrant-red, vibrant-muted palette presets"
```

---

### Task 3: Build the `PaletteSwitcher` component

**Files:**
- Create: `src/components/dev/PaletteSwitcher.astro`

- [ ] **Step 1: Write the component**

Create `src/components/dev/PaletteSwitcher.astro`:

```astro
---
const THEMES = [
  { id: "current", label: "Current" },
  { id: "vibrant-green", label: "Vibrant · Green" },
  { id: "vibrant-red", label: "Vibrant · Red" },
  { id: "vibrant-muted", label: "Vibrant · Muted" },
] as const;
---

<div class="palette-switcher" role="group" aria-label="Preview color palette">
  {
    THEMES.map((t) => (
      <button type="button" data-theme-option={t.id}>
        {t.label}
      </button>
    ))
  }
</div>

<style>
  .palette-switcher {
    position: fixed;
    left: var(--space-5);
    bottom: var(--space-5);
    z-index: var(--z-toast);
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding: var(--space-2);
    background: var(--cream-80);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-pill);
    box-shadow: var(--shadow-2);
  }

  .palette-switcher button {
    padding: var(--space-2) var(--space-4);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-fg);
    font-family: var(--font-mono);
    font-size: var(--fs-caption);
    text-transform: uppercase;
    letter-spacing: var(--ls-wide);
    cursor: pointer;
    transition:
      background-color var(--duration-fast) var(--ease-out-expo),
      border-color var(--duration-fast) var(--ease-out-expo);
  }

  .palette-switcher button:hover {
    border-color: var(--color-border-strong);
  }

  .palette-switcher button[aria-pressed="true"] {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--cream);
  }

  @media print {
    .palette-switcher {
      display: none;
    }
  }
</style>

<script>
  const STORAGE_KEY = "cryostat-theme-preview";
  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-theme-option]");

  function applyTheme(id: string) {
    if (id === "current") {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = id;
    }
    localStorage.setItem(STORAGE_KEY, id);
    buttons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.themeOption === id));
    });
  }

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => applyTheme(btn.dataset.themeOption!));
  });

  applyTheme(localStorage.getItem(STORAGE_KEY) ?? "current");
</script>
```

- [ ] **Step 2: Verify — type/template check**

Run: `npx astro check`
Expected: `0 errors, 0 warnings`.

- [ ] **Step 3: Commit**

```bash
git add src/components/dev/PaletteSwitcher.astro
git commit -m "feat: add dev-only PaletteSwitcher component"
```

---

### Task 4: Wire the switcher into `Base.astro` (dev-only)

**Files:**
- Modify: `src/layouts/Base.astro:1-8` (imports), `src/layouts/Base.astro:75-80` (head), `src/layouts/Base.astro:174-177` (body, before closing)

- [ ] **Step 1: Import the component**

In `src/layouts/Base.astro`, find line 6-7:

```astro
import GrainOverlay from "../components/GrainOverlay.astro";
import Cursor from "../components/Cursor.astro";
```

Replace with:

```astro
import GrainOverlay from "../components/GrainOverlay.astro";
import Cursor from "../components/Cursor.astro";
import PaletteSwitcher from "../components/dev/PaletteSwitcher.astro";
```

- [ ] **Step 2: Add the FOUC-prevention script to `<head>`**

Find lines 75-79:

```astro
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="generator" content={Astro.generator} />
    <title>{pageTitle}</title>
```

Replace with:

```astro
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="generator" content={Astro.generator} />
    {
      import.meta.env.DEV && (
        <script is:inline>
          (function () {
            var t = localStorage.getItem("cryostat-theme-preview");
            if (t && t !== "current") document.documentElement.dataset.theme = t;
          })();
        </script>
      )
    }
    <title>{pageTitle}</title>
```

- [ ] **Step 3: Render the switcher in `<body>`**

Find lines 176-177:

```astro
    <a href="#main" class="back-to-top" aria-label="Back to top">↑</a>

    <style>
```

Replace with:

```astro
    <a href="#main" class="back-to-top" aria-label="Back to top">↑</a>

    {import.meta.env.DEV && <PaletteSwitcher />}

    <style>
```

- [ ] **Step 4: Verify — type/template check**

Run: `npx astro check`
Expected: `0 errors, 0 warnings`.

- [ ] **Step 5: Verify — dev server shows the switcher**

Run: `astro dev --background` (per this repo's CLAUDE.md convention)

Then: `curl -s http://localhost:4321/ | grep -c 'palette-switcher'`
Expected: `1` or more (switcher markup present in dev HTML).

Run: `astro dev stop`

- [ ] **Step 6: Verify — production build excludes the switcher**

Run: `npx astro build && grep -rl 'palette-switcher' dist/ || echo "NOT FOUND (expected)"`
Expected: `NOT FOUND (expected)` — confirms `import.meta.env.DEV` branch is stripped from the prod build.

- [ ] **Step 7: Commit**

```bash
git add src/layouts/Base.astro
git commit -m "feat: render PaletteSwitcher and theme-preload script in dev only"
```

---

### Task 5: Wire `--accent-secondary` into the Contact CTA

**Files:**
- Modify: `src/components/editorial/Contact.astro:87-105`

- [ ] **Step 1: Swap the CTA button's border/background tokens**

Find lines 87-105:

```css
  .contact__lead a {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    color: var(--cream);
    padding: var(--space-3) var(--space-5);
    border: var(--border-width) solid var(--cream-40);
    border-radius: var(--radius-pill);
    background: var(--cream-10);
    will-change: transform;
    transition:
      border-color var(--duration-fast) var(--ease-out-expo),
      background-color var(--duration-fast) var(--ease-out-expo);
  }

  .contact__lead a:hover {
    border-color: var(--cream);
    background: var(--cream-20);
  }
```

Replace with:

```css
  .contact__lead a {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    color: var(--cream);
    padding: var(--space-3) var(--space-5);
    border: var(--border-width) solid var(--accent-secondary);
    border-radius: var(--radius-pill);
    background: var(--accent-secondary-10);
    will-change: transform;
    transition:
      border-color var(--duration-fast) var(--ease-out-expo),
      background-color var(--duration-fast) var(--ease-out-expo);
  }

  .contact__lead a:hover {
    border-color: var(--cream);
    background: var(--accent-secondary-20);
  }
```

- [ ] **Step 2: Verify — build**

Run: `npx astro build`
Expected: exits 0.

- [ ] **Step 3: Commit**

```bash
git add src/components/editorial/Contact.astro
git commit -m "feat: give the Contact CTA button the secondary accent"
```

---

### Task 6: Manual visual verification across themes

**Files:** none (verification only)

- [ ] **Step 1: Start the dev server**

Run: `astro dev --background`

- [ ] **Step 2: Cycle all four themes on `/styleguide`**

Open `http://localhost:4321/styleguide` in a browser. Click each
PaletteSwitcher button (bottom-left) in turn: `Current`, `Vibrant · Green`,
`Vibrant · Red`, `Vibrant · Muted`. For each, confirm:
- The full token swatch grid updates (ink/cream/accent swatches all shift).
- No swatch renders as broken/transparent (would indicate a missing `-rgb`
  override in that `[data-theme]` block).

- [ ] **Step 3: Cycle all four themes on the home page**

Open `http://localhost:4321/`. Re-select each theme (persists via
`localStorage`, so it carries over on navigation — confirm it does). Check
hero, nav, and body text stay legible in every theme.

- [ ] **Step 4: Cycle all four themes on a blog post**

Open any post under `http://localhost:4321/blog/`. Check code blocks
(`--code-*` tokens) and inline links render legibly in every theme,
especially `vibrant-red` (red accent behind `--code-keyword` /
`--color-link`).

- [ ] **Step 5: Check the Contact CTA button specifically**

Scroll to the Contact section on the home page (or wherever it renders).
Confirm the email button's border/background visibly uses the secondary
accent (green outline, red-on-`vibrant-green`; red outline in `vibrant-red`;
muted tones in `vibrant-muted`), and that button text stays legible on
hover in every theme.

- [ ] **Step 6: Confirm no console errors**

Open the browser devtools console on each page from Steps 2-5. Confirm no
errors logged (in particular no `localStorage`/`dataset` errors from
`PaletteSwitcher`'s script).

- [ ] **Step 7: Stop the dev server**

Run: `astro dev stop`

- [ ] **Step 8: Record the outcome**

No commit for this task (verification only). If any check in Steps 2-6
fails, fix the specific token/component from the relevant earlier task and
re-run this task's checklist before proceeding.

---
