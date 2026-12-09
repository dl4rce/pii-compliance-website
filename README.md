# PII·FILTER — product website

Static marketing website for the PII/PHI appliance project of
4rce.com Digital Technologies GmbH.

**Website:** https://dl4rce.github.io/pii-compliance-website/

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

## Demo and 3D viewer

- Text processing stays in the browser; no appliance/API calls, cookies,
  trackers, analytics, remote fonts or CDN dependencies.
- The 100 fictional documents cover 20 contexts in English and German.
  Regenerate with `npm run generate:documents`. Curated redactions illustrate the
  experience; they are not live neural inference or an accuracy benchmark.
- The logarithmic speed control drives a simulated count and visual flow.
  Recorded throughput is separate, workload-specific and explained in the page.
- The board is an original procedural reconstruction, not a scan or exact CAD
  assembly. It uses self-hosted Three.js with an accessible SVG fallback.
  Third-party licensing is in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Estimated power and modelled scenarios remain identified as such.

## GitHub Pages

`.github/workflows/pages.yml` builds, tests and publishes the allowlisted site via
GitHub Actions. The deployment uses the repository's `github-pages` environment.
Only pushes to `main` or explicit workflow dispatches deploy. No custom domain is
configured. Search indexing remains disabled (`noindex,nofollow`) for this preview;
that is not access control—the website and this repository are public.

Site content © 4rce.com Digital Technologies GmbH. Public availability does not
grant an open-source licence to the site content. Included third-party software
retains its own licence.
