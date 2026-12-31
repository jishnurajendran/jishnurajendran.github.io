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

// Historical note: keys used to be derived as `${firstAuthorSurname}_${year}`,
// which produced keys like `giannelli_2022` that don't match the keys in the
// author's pre-existing legacy/_bibliography/papers.bib (e.g. `Giannelli2022`).
// Since nothing has ever been published referencing the generated keys, and
// the content collection's entry id is literally the legacy .bib key (each
// publication's JSON filename is named after it, e.g. Giannelli2022.json),
// we key off the collection entry id so generated BibTeX matches the
// author's own LaTeX documents and any collaborator's bibliography.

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

// Punctuation with no direct 7-bit ASCII/LaTeX-source representation.
// These are handled separately from PRECOMPOSED_TO_LATEX because they are
// not letters and never carry combining marks.
const PUNCTUATION_TO_LATEX: Record<string, string> = {
  "–": "--", // en dash
  "—": "---", // em dash
  "‘": "`", // left single quotation mark
  "’": "'", // right single quotation mark
  "“": "``", // left double quotation mark
  "”": "''", // right double quotation mark
  " ": "~", // non-breaking space -> LaTeX's own non-breaking space
};

function escapeLatexUnicode(value: string): string {
  let out = "";
  for (const grapheme of value.normalize("NFD")) {
    if (PRECOMPOSED_TO_LATEX[grapheme]) {
      out += PRECOMPOSED_TO_LATEX[grapheme];
      continue;
    }
    if (PUNCTUATION_TO_LATEX[grapheme]) {
      out += PUNCTUATION_TO_LATEX[grapheme];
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
  // escapeBrace must run BEFORE escapeLatexUnicode: escapeLatexUnicode emits
  // LaTeX accent macros that legitimately contain braces (e.g. `\`{\i}`).
  // Running escapeBrace second would backslash-escape those braces too,
  // producing invalid LaTeX like `\`\{i\}`.
  return `  ${name} = {${escapeLatexUnicode(escapeBrace(value))}}`;
}

export function toBibtex(pub: Pub, key: string): string {
  const authorField = pub.authors.join(" and ");

  const fields: (string | null)[] = [field("author", authorField), field("title", pub.title)];

  if (isThesis(pub)) {
    fields.push(field("school", pub.venue), field("year", String(pub.year)));
    if (pub.month) fields.push(field("month", pub.month));
    // The legacy .bib mislabels this handle.net persistent link as `doi`;
    // it is not a DOI. Emit it as `url`, which is also what pub.url already
    // points to for the thesis record.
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
