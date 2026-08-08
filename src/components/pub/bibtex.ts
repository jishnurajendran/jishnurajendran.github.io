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

function field(name: string, value: string | undefined): string | null {
  if (!value) return null;
  return `  ${name} = {${escapeBrace(value)}}`;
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
