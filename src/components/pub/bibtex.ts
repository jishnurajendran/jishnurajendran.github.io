/**
 * BibTeX generation for a single publication entry.
 *
 * Pure, dependency-free string formatting — no client bundle cost beyond
 * what's needed for the "Copy BibTeX" button (PublicationRecord.astro).
 * Handles the one @phdthesis entry (rajendran_2024.json, key
 * rajendran_2024 — Jishnu's PhD thesis at Universita degli Studi di
 * Catania) distinctly from the six @article entries.
 */
import type { CollectionEntry } from "astro:content";

type Pub = CollectionEntry<"publications">["data"];

function isThesis(pub: Pub): boolean {
  return pub.abbr === "UNICT" || /universit/i.test(pub.venue);
}

function firstAuthorSurname(pub: Pub): string {
  const first = pub.authors[0] ?? "unknown";
  const surname = first.split(",")[0]?.trim() ?? first;
  return surname
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function bibtexKey(pub: Pub): string {
  return `${firstAuthorSurname(pub)}_${pub.year}`;
}

function escapeBrace(value: string): string {
  return value.replace(/([{}])/g, "\\$1");
}

// Task 8 fix (deferred-minor T5): author/title/venue text can contain
// Unicode (e.g. "Macrì") emitted raw into the .bib output. Classic 7-bit
// BibTeX chokes on that; this site's audience is physicists who paste
// citations straight into LaTeX toolchains that may not be biber/UTF-8.
// LaTeX accent macros (`\`{i}`, `{\ss}`, ...) are valid input to BOTH
// classic bibtex and modern biber, so escaping this way fixes the 7-bit
// case without breaking anyone on a UTF-8 pipeline.
const COMBINING_TO_LATEX: Record<string, string> = {
  "̀": "`", // grave
  "́": "'", // acute
  "̂": "^", // circumflex
  "̃": "~", // tilde
  "̄": "=", // macron
  "̆": "u", // breve
  "̇": ".", // dot above
  "̈": '"', // diaeresis
  "̊": "r", // ring above
  "̋": "H", // double acute
  "̌": "v", // caron
  "̧": "c", // cedilla
  "̨": "k", // ogonek
};

// Precomposed letters that do not decompose into base + combining mark
// under NFD (ligatures / stroked letters), mapped to their LaTeX macros.
const PRECOMPOSED_TO_LATEX: Record<string, string> = {
  "ß": "{\\ss}",
  "æ": "{\\ae}",
  "Æ": "{\\AE}",
  "œ": "{\\oe}",
  "Œ": "{\\OE}",
  "ø": "{\\o}",
  "Ø": "{\\O}",
  "ł": "{\\l}",
  "Ł": "{\\L}",
  "å": "{\\aa}",
  "Å": "{\\AA}",
};

function escapeLatexUnicode(value: string): string {
  let out = "";
  for (const grapheme of value.normalize("NFD")) {
    if (PRECOMPOSED_TO_LATEX[grapheme]) {
      out += PRECOMPOSED_TO_LATEX[grapheme];
      continue;
    }
    out += grapheme;
  }
  // Fold each base letter + trailing run of combining marks into nested
  // LaTeX accent macros, innermost mark first (so a single accent produces
  // the familiar {\`{i}} form; stacked accents nest correctly).
  out = out.replace(
    /([A-Za-z])((?:[̀-ͯ])+)/g,
    (_match, base: string, marks: string) => {
      const accents = Array.from(marks).reverse();
      let result = base;
      for (const mark of accents) {
        const cmd = COMBINING_TO_LATEX[mark];
        if (!cmd) continue; // unknown combining mark: drop it, keep the base letter
        result = `\\${cmd}{${result}}`;
      }
      return `{${result}}`;
    },
  );
  return out;
}

function field(name: string, value: string | undefined): string | null {
  if (!value) return null;
  return `  ${name} = {${escapeBrace(escapeLatexUnicode(value))}}`;
}

export function toBibtex(pub: Pub): string {
  const key = bibtexKey(pub);
  const authorField = pub.authors.join(" and ");

  const fields: (string | null)[] = [field("author", authorField), field("title", pub.title)];

  if (isThesis(pub)) {
    fields.push(field("school", pub.venue), field("year", String(pub.year)));
    if (pub.month) fields.push(field("month", pub.month));
    if (pub.doi) fields.push(field("doi", pub.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, "")));
    if (pub.url) fields.push(field("url", pub.url));
    const body = fields.filter(Boolean).join(",\n");
    return `@phdthesis{${key},\n${body}\n}`;
  }

  fields.push(field("journal", pub.venue));
  if (pub.volume) fields.push(field("volume", pub.volume));
  if (pub.number) fields.push(field("number", pub.number));
  if (pub.pages) fields.push(field("pages", pub.pages));
  fields.push(field("year", String(pub.year)));
  if (pub.month) fields.push(field("month", pub.month));
  if (pub.doi) fields.push(field("doi", pub.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, "")));
  if (pub.arxiv) fields.push(field("eprint", pub.arxiv));
  if (pub.arxiv) fields.push(field("archivePrefix", "arXiv"));
  if (pub.url) fields.push(field("url", pub.url));

  const body = fields.filter(Boolean).join(",\n");
  return `@article{${key},\n${body}\n}`;
}
