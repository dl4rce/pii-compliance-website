# PII·FILTER — product website

Static marketing website for the PII/PHI appliance project of
4rce.com Digital Technologies GmbH.

**Website:** https://pii.4rce.com/ · [Deutsch](https://pii.4rce.com/de.html)

## Repository scope

This repository contains website content, self-hosted runtime assets, build source,
small fictional demo fixtures and website tests only. Product implementation,
operational records, raw vendor design files and private project knowledge are
not part of this repository or its deployed artifact.

## Preview and checks

```bash
npm ci --ignore-scripts
npm run build:board
npm test
npm run test:browser
npm run build:pages
python3 -m http.server 8080 --directory dist
```

Browser checks use installed Chrome, or `BROWSER_EXECUTABLE=/path/to/chromium`.
The static site works without Node after building. `dist/` contains only the
explicit runtime allowlist from `scripts/build-pages.cjs`, not repository metadata,
source, tests or documentation.

## Product pages and pilot brief

Maintain matching sections and navigation in `index.html` and `de.html`. Both use
one editor, replay and board renderer. The original English and German A4 samples
remain in their source language. Legal pages are linked in English.
Run `npm run build:briefs` with Chrome or `BROWSER_EXECUTABLE` after changing the
use cases or the pilot plan. Check both two-page A4 PDFs and commit them with the
source. The pilot checklist describes future measurements, not achieved accuracy
or power. The contact links contain only a blank enquiry template.

## Demo and 3D viewer

- Text processing stays in the browser; no appliance/API calls, cookies,
  trackers, analytics, remote fonts or CDN dependencies.
- The 100 fictional documents cover 20 contexts in English and German.
  Regenerate with `npm run generate:documents`. Curated redactions illustrate the
  experience; they are not live neural inference or an accuracy benchmark.
- The logarithmic speed control drives a simulated count and visual flow.
  Playback starts at 300 documents/s to match the rounded board reference.
  The expandable method note retains the measured 302.58 documents/s for structured
  identifiers only (3 KB, four concurrent requests, 7 December 2026).
- The board is an original procedural reconstruction, not a scan or exact CAD
  assembly. It uses self-hosted Three.js with an accessible SVG fallback.
  Third-party licensing is in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Estimated power and modelled scenarios remain identified as such.

## GitHub Pages

`.github/workflows/pages.yml` builds, tests and publishes the allowlisted site via
GitHub Actions. The deployment uses the repository's `github-pages` environment.
Only pushes to `main` or explicit workflow dispatches deploy. The custom domain is `pii.4rce.com`. Search indexing remains disabled (`noindex,nofollow`) for this preview;
that is not access control—the website and this repository are public.

Site content © 4rce.com Digital Technologies GmbH. Public availability does not
grant an open-source licence to the site content. Included third-party software
retains its own licence.
