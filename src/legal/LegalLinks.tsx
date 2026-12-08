import './legal.css'

type LegalLinksProps = {
  // The app's own base URL. Vite builds with base './', so the links stay
  // relative and work at the custom-domain root and under a repository subpath.
  baseUrl?: string
}

// MUSIC-TREE-LEGAL-001: discreet native links to the static legal pages in
// public/impressum/ and public/datenschutz/. They open in a new tab so the
// running app (guest session, account, recovery screen, form drafts) is never
// unmounted. The component reads and writes no storage and sends nothing.
// Explicit filenames also bypass Vite's SPA fallback for public directories.
export function LegalLinks({ baseUrl = import.meta.env.BASE_URL }: LegalLinksProps) {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return <footer className="legal-links" lang="de">
    <nav aria-label="Rechtliches">
      <a href={`${base}impressum/index.html`} target="_blank" rel="noopener">
        Impressum<span className="legal-links-hint"> (öffnet in einem neuen Tab)</span>
      </a>
      <span className="legal-links-separator" aria-hidden="true">·</span>
      <a href={`${base}datenschutz/index.html`} target="_blank" rel="noopener">
        Datenschutz<span className="legal-links-hint"> (öffnet in einem neuen Tab)</span>
      </a>
    </nav>
  </footer>
}
