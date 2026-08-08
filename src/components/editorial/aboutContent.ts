/**
 * Parses src/content/about.md (Task 1's verbatim extract of the researcher's
 * own about-page copy) into the four pieces the home page and CV consume:
 * role tagline, bio paragraph, expertise list, research-interests paragraph.
 *
 * Constraint 9: this module must never alter the words themselves. The only
 * transformation applied is a minimal inline-markdown-to-HTML pass (bold,
 * links) so the existing markdown syntax renders instead of appearing as
 * literal asterisks/brackets in the browser — every word, in the same
 * order, is preserved exactly as written in about.md.
 */
import raw from "../../content/about.md?raw";

/** Converts `**bold**` and `[text](url)` to HTML without touching any other text. */
export function mdInline(input: string): string {
  return input
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

function section(md: string, heading: string): string {
  const re = new RegExp(`###\\s+\\*{0,2}${heading}\\*{0,2}\\n\\n([\\s\\S]*?)\\n\\n---`, "m");
  const match = md.match(re);
  return match ? match[1].trim() : "";
}

const tagline = (() => {
  const match = raw.match(/###\s+`([^`]+)`/);
  return match ? match[1].trim() : "";
})();

const bioRaw = section(raw, "About Me");

const expertiseRaw = section(raw, "Expertise");
const expertise = expertiseRaw
  .split("\n")
  .map((line) => line.replace(/^-\s*`?/, "").replace(/`?\s*$/, "").trim())
  .filter(Boolean);

const researchInterestsRaw = section(raw, "Research Interests");

export const about = {
  tagline,
  bioHtml: mdInline(bioRaw),
  expertise,
  researchInterestsHtml: mdInline(researchInterestsRaw),
};
