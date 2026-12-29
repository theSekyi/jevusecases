# jevusecases

What people are actually shipping with [Jev](https://typesafe.ai) (TypeSafe AI's decision model), tracked as they ship. Live at [jevusecases.com](https://jevusecases.com).

A directory of real projects, filtered by what they replace, whether they've been benchmarked, and whether there's code to copy — not a marketing site for Jev itself.

## Development

```bash
npm install
npm run dev         # pages only, with hot reload, on http://localhost:3000
```

`npm run dev` has no API, so the live feed stays empty and the submit form reports an error. To run the whole site, build it and start the Worker over the result:

```bash
npm run build       # writes every page and share image to out/
npx wrangler d1 migrations apply DB --local   # once, to create the local database
npm run cf:preview
```

The data the site renders (`src/data/projects.json`) is generated from `src/data/entries/*/entry.json` automatically before `dev`/`build`/`test` — it's gitignored, so there's nothing to keep in sync by hand. See [CONTRIBUTING.md](CONTRIBUTING.md) to add an entry.

```bash
npm test           # run tests
npm run lint        # lint
npx tsc --noEmit    # typecheck
```

### Repository facts

Project pages show each repository's licence, language, last commit and stars, from the snapshot in `src/data/github-facts.json`. Nothing refreshes it automatically, and neither the site nor its build calls GitHub. To refresh it, about once a month:

```bash
GITHUB_TOKEN=$(gh auth token) node scripts/refresh-github-facts.ts --dry-run   # counts only
GITHUB_TOKEN=$(gh auth token) node scripts/refresh-github-facts.ts
```

Review the diff and open a pull request. If GitHub gives no clear answer for a repository, its last facts stay, with their own date, and the command says so and ends with an error. Run it again later.

## Hosting

The site runs on Cloudflare at `www.jevusecases.com`; the bare domain redirects there. `next build` exports every public page as a static file. The build stops at 20,000 files, the most Cloudflare's free plan takes, which is about 3,900 projects. A small Worker (`src/worker.ts`) serves those files and handles admin identity, analytics and submissions. D1 stores analytics and the admin allowlist.

```bash
npm run cf:deploy:preview         # Deploy the built site to preview
npm run db:migrate:preview        # Apply preview D1 schema changes
npm run admin:d1 -- lookup <IP> preview
```

Preview excludes analytics writes and disables submissions. It uses an isolated D1 database. Production uses `wrangler.production.jsonc` with writes and submissions enabled. Production workers.dev is disabled; zone routes serve both public hostnames.

Admin access requires a signed Cloudflare Access token and an active D1 admin record on every request. Configure `ACCESS_ISSUER` and `ACCESS_AUD` for the Access application. Protect both `/admin` and `/api/admin`; direct Worker requests without a valid token fail closed. `/admin/login` redirects an authenticated administrator to `/admin`. Access handles email codes and logout.

Set `VISITOR_HASH_SECRET` and `GITHUB_SUBMIT_TOKEN` through Wrangler secrets. Never change the visitor secret: the hashes already stored would stop matching. Keep production credentials outside the repository and build directory.

```bash
npm run admin:d1 -- invite <email> production
npm run admin:d1 -- revoke <email> production
npm run admin:d1 -- delete-visitor <IP> production
```

In production, `delete-visitor` clears D1 and then prints the same statements to run in the Neon SQL editor. Run both: Neon still holds the records made before 2026-10-08. Once that copy is deleted, the second step goes away.

An invitation also needs an explicit matching Access policy. Revocation takes effect at the next allowlist check and deletes legacy sessions.

Every push to `main` runs the deployment workflow: tests, lint, type check, static build, D1 migrations, deploy. **A merge therefore changes production, and applies any new file in `migrations/` first.** The workflow stops before doing anything if the target environment has no `CLOUDFLARE_API_TOKEN`. Its last step fails unless the version it uploaded is serving all traffic and the public pages come from that build.

Before adding the production token:

1. Restrict the GitHub `Production` environment to the `main` branch (Settings, Environments, Deployment branches). Without this, a workflow edited on another branch could read the token.
2. Create a token limited to D1 and Workers scripts on this account and Workers routes on the `jevusecases.com` zone. Cloudflare cannot limit it to one Worker, so do not put the same kind of token in `Preview` unless that environment is restricted to `main` too.
3. Run `npx wrangler d1 migrations list DB --remote --config wrangler.production.jsonc`. If it lists `0001_initial.sql`, the tables were created without a migration record: fix that first, because applying the file again fails.

To undo a release:

1. Find what is running: `npx wrangler deployments status --config wrangler.production.jsonc`. If the workflow failed before its deploy step, the previous version is still live and needs no rollback. Check the "Apply migrations" step separately: it runs before the deploy, so the database may have changed.
2. Take the earlier version ID from the workflow's "Record recovery points" step and run `npx wrangler rollback <version-id> --config wrangler.production.jsonc`. Always pass the ID: without one, Wrangler picks the deployment before the active one, which may not be the one you want.

A rollback does not touch the database, so a migration must stay compatible with the version before it. If the data has to go back too, that step also logged a bookmark for `npx wrangler d1 time-travel restore DB --bookmark <id> --config wrangler.production.jsonc`. A restore replaces the whole database: visits and clicks since the bookmark are lost, and administrators revoked and visitor records deleted since then come back. Repeat those revocations and deletions before reopening admin access.

The site ran on Vercel and Neon until 2026-10-08. The server build that could go back there has been removed from this repository. The old Vercel deployment and Neon data still exist: delete only what is confirmed to belong to this site.

## Sharing links

Add `?ref=` to a link you share (for example `https://www.jevusecases.com/?ref=newsletter`) and the admin traffic page can tell that source apart from others on the same site. Tags use letters, numbers, `-` and `_`, up to 40 characters.

## Contributing

Want to add a project to the site? See [CONTRIBUTING.md](CONTRIBUTING.md).
