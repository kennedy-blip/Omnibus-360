# Omnibus 360

A live GitHub portfolio and repository explorer. Browse public users' repositories, filter or paginate through them, or enter a GitHub username, `owner/repo`, or repository URL. Each project view fetches live GitHub data, author-written documentation when present, and a generated evidence-based guide when it is missing.

## Run locally

```bash
npm install
cp .env.example .env.local # optional
npm run dev
```

Open http://localhost:3000. By default the homepage loads `kennedy-blip`; set `NEXT_PUBLIC_GITHUB_USERNAME` to feature another user. `GITHUB_TOKEN` is optional, server-only, and increases GitHub API rate limits. Never put it in a `NEXT_PUBLIC_` variable. On Node.js, `NODE_USE_SYSTEM_CA=1` lets the dev process trust the host's system certificate authorities while retaining TLS verification.

## Repository guide and live preview behavior

- The app reads the real GitHub repository metadata, README, languages, latest commit, root package manifests, and a capped shallow Contents API file listing. GitHub results are cached for five minutes where supported.
- If there is no README or declared purpose, the generated Project Guide uses actual repository description/topics, language statistics, manifests, scripts, recent commit, and file names. It explicitly labels inferences and never claims to have discovered features it cannot verify. Suggested commands are hints, not endorsed instructions.
- Markdown in README and discovered docs is sanitized before rendering. Selected files are fetched from GitHub; Markdown files render as docs and source files display as text.
- Preview resolution uses a GitHub `homepage`, GitHub Pages only when enabled in repo metadata, or an explicit `onrender.com` URL found in README. We do not guess Render deployment URLs.
- The built-in preview lab can run small static HTML sites using their actual public GitHub `index.html` and up to eight local JS/CSS assets. It runs only in a browser `srcdoc` iframe with an opaque sandbox origin, a restrictive CSP, no same-origin access, and no `connect-src`; it does not execute repo code on our server. External scripts, framework builds, JavaScript modules, and larger bundles are refused rather than silently run in a weaker mode.
- If a repository is not supported by that static runner, the UI offers a clearly labeled external StackBlitz link. It is a third-party option, not a guarantee. Existing deployed sites always have an open-in-new-tab fallback because many websites block iframe embedding.
- GitHub listings and detail/preview endpoints exclude private repos even if a server-only token is configured. Forks and archived repos are omitted from portfolio listings.

## Current limits / next steps

- The built-in runner is intentionally static-only. Next/React, Vite module-based, Python, backend, and other build-dependent projects need a separate browser runtime or their real deployed URL; arbitrary builds are never run on the server.
- User listings paginate in batches of 100. Project file listings are shallow and capped; the app does not fetch full monorepo trees.
- OAuth/private-repo access, owner-curated ordering, and isolated screenshot capture are not implemented. Arbitrary URL screenshotting needs SSRF defenses and a dedicated worker.
