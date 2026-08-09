# Vibrant palette + fast-test switcher — design

## Context

Site's color system lives entirely in `src/styles/tokens.css`: a strict duotone
core (`--ink`, `--cream`) plus exactly one `--accent`, with all other color
usage derived from those three via alpha ramps and `color-mix`. `/styleguide`
renders every token as a visual swatch grid — the existing verification
surface.

Goal: adopt a more vibrant, book-sourced palette, and add a way to preview
palette options live without rebuilding, before committing to one.

## Palette source

Exact match confirmed against colorcombinations.org's digitization of Sanzo
Wada's *A Dictionary of Color Combinations* (1933): plate **Madder Red &
Evergreen** (Akane/Tokiwa), Edo era, slug `akane-tokiwa`.

| Role (book name) | Hex | Meaning |
|---|---|---|
| Akane (茜) | `#B23B3B` | Madder red |
| Tokiwa (常磐) | `#344E3D` | Evergreen |
| Suna-iro (砂色) | `#EAE1CC` | Sand |
| Sumi (墨) | `#2B2B2B` | Ink black |

Source: Sanzo Wada, *A Dictionary of Color Combinations* (1933), via
colorcombinations.org (CC-BY-4.0, attribution required) — same citation
convention already used in `tokens.css` comments (e.g. "Sanzo Wada #348").

## Token architecture

`tokens.css`'s Global Constraint 1 changes from "ink + cream + ONE accent" to
"ink + cream + accent-primary + accent-secondary":

- Keep the existing `--accent` variable name as the primary accent — all 14
  current call sites (links, focus ring, code keyword, reading-progress bar,
  card/blockquote borders) are left untouched; their rendered color just
  changes with the active palette.
- Add `--accent-secondary`, `--accent-secondary-rgb`, and a matching alpha
  ramp (`-10/-20/-40/-60/-80`) mirroring the existing `--accent-*` ramp.
- Add `--accent-secondary-strong` via `color-mix` with `--ink`, mirroring
  `--accent-strong`.
- Secondary accent is reserved for sparing CTA/highlight use, not general UI.
  First (only) wiring: the magnetic email button in `Contact.astro`, whose
  background/border switches from `--accent` to `--accent-secondary`.

Because every alpha/derived token already reads from the `*-rgb` custom
properties generically (e.g. `--ink-10: rgba(var(--ink-rgb), 0.1)`), a theme
only needs to override the ~8 base variables (`--ink`, `--cream`, `--accent`,
`--accent-secondary`, and their four `-rgb` companions) — every derived ramp
value recomputes automatically. No duplication of ramp math per theme.

## Palette presets

Four presets, selected via `[data-theme="name"]` blocks appended to
`tokens.css` (or a new `src/styles/themes.css` imported after it — implementer's
call):

1. **`current`** (default — no `data-theme` attribute needed): today's
   pine/cream duotone, unchanged.
2. **`vibrant-green`**: ink=Sumi `#2B2B2B`, cream=Suna-iro `#EAE1CC`,
   accent=Tokiwa `#344E3D`, accent-secondary=Akane `#B23B3B`. Green as the
   everyday accent (calmer), red reserved for the CTA moment.
3. **`vibrant-red`**: same ink/cream, accent=Akane `#B23B3B`,
   accent-secondary=Tokiwa `#344E3D`. Swapped emphasis — bolder, warmer
   everyday accent.
4. **`vibrant-muted`**: same ink/cream, both accents desaturated via
   `color-mix(in srgb, <accent>, var(--ink) 18%)` — a softer alternative for
   side-by-side comparison against the two saturated options.

## Switcher (dev-only)

New component `src/components/dev/PaletteSwitcher.astro`, rendered from
`Base.astro` only when `import.meta.env.DEV` is true (so it is fully absent
from the production build, not just hidden).

- Floating pill row, bottom-right, one button per theme name (`current`,
  `vibrant-green`, `vibrant-red`, `vibrant-muted`).
- Click sets `document.documentElement.dataset.theme = name`.
- Persists choice to `localStorage` (`cryostat-theme-preview`); a small inline
  script reapplies it on page load, before first paint, to avoid a flash of
  the wrong theme.

## Verification

`/styleguide`'s existing token swatch grid is the primary proof surface —
cycling the switcher there shows every color role at once. Additionally spot
check the switcher across home, a blog post, and the Contact page (for the
CTA button) in all four themes, watching for contrast or hue clashes (e.g.
red-on-cream link legibility, code-block accent readability).

## Out of scope

- Recoloring beyond the one CTA wiring — the rest of the UI is ink/cream
  neutral by design and shifts automatically via tokens.
- A production-facing theme toggle (switcher is dev-only per decision above).
- A formal accessibility contrast audit of the new accents — spot-checked
  during testing only, not exhaustively verified up front.
- Promoting a chosen palette into `:root` permanently and removing the
  switcher — a separate follow-up decision made after live testing, not part
  of this task.
