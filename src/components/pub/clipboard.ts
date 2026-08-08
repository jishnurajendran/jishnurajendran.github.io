/**
 * Progressive-enhancement wiring for the "Copy BibTeX" buttons rendered by
 * PublicationRecord.astro. Pure event delegation on document — works
 * whether the buttons come from the full publications list or the
 * compact SelectedPublications block. No-op if JS never runs (the
 * button is a plain <button>, not a link, so without JS it does
 * nothing rather than breaking anything).
 */
export function initBibtexCopy(): void {
  document.addEventListener("click", async (event) => {
    const target = event.target as HTMLElement | null;
    const button = target?.closest<HTMLButtonElement>("[data-copy-bibtex]");
    if (!button) return;

    const targetId = button.getAttribute("data-bibtex-target");
    const pre = targetId ? document.getElementById(targetId) : null;
    const status = button.parentElement?.querySelector<HTMLElement>(".pub-record__copy-status");
    if (!pre) return;

    const text = pre.textContent ?? "";
    try {
      await navigator.clipboard.writeText(text);
      if (status) status.textContent = "Copied BibTeX to clipboard.";
    } catch {
      if (status) status.textContent = "Could not copy — select the citation text manually.";
    }

    if (status) {
      window.setTimeout(() => {
        status.textContent = "";
      }, 4000);
    }
  });
}
