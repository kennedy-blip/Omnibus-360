# Omnibus 360

A live GitHub portfolio and repository explorer. Browse a public user's repositories, filter the results, or enter a GitHub username, `owner/repo`, or repository URL to go directly to a project. The project view reads the repository's actual README and Git tree from GitHub; selecting a file fetches that file's actual source. A deployed homepage or GitHub Pages site can be opened as a live preview.

## Run locally

```bash
npm install
cp .env.example .env.local # optional
npm run dev
```

Open http://localhost:3000. By default the homepage loads `kennedy-blip`; set `NEXT_PUBLIC_GITHUB_USERNAME` to feature another user. `GITHUB_TOKEN` is optional, server-only, and increases GitHub API rate limits. Never put it in a `NEXT_PUBLIC_` variable. On Node.js, `NODE_USE_SYSTEM_CA=1` lets the dev process trust the host's system certificate authorities while retaining TLS verification.

## Real-world behavior and safety

- The app uses live GitHub REST API endpoints for profile repositories, repo metadata, README, recursive Git tree, and selected file contents. Next.js caches GitHub responses for five minutes.
- User listing paginates through GitHub's API in batches of 100 and excludes forks and archived repositories.
- A public repository is never cloned or run on our server. When GitHub reports a homepage, the app only embeds HTTP(S) URLs in a restricted sandboxed iframe and also offers a direct external link. GitHub Pages is inferred only when GitHub reports Pages enabled. If no deployment is known, a StackBlitz GitHub import link is offered as an external, third-party option; this is not a guarantee that the project can run there.
- README Markdown is rendered with `rehype-sanitize` and `remark-gfm`.
- Only public repositories are supported; OAuth and private repository access are not implemented.

## Roadmap

Add pagination for users with more than 100 repositories; owner-curated featured ordering and descriptions; additional documentation discovery; and deployment-health information. Screenshot capture of arbitrary URLs must wait until SSRF protections and an isolated worker are implemented.
