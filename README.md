# jevusecases

What people are actually shipping with [Jev](https://typesafe.ai) (TypeSafe AI's decision model), tracked as they ship. Live at [jevusecases.com](https://jevusecases.com).

A directory of real projects, filtered by what they replace, whether they've been benchmarked, and whether there's code to copy — not a marketing site for Jev itself.

## Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The data the site renders (`src/data/projects.json`) is generated from `src/data/entries/*/entry.json` automatically before `dev`/`build`/`test` — it's gitignored, so there's nothing to keep in sync by hand. See [CONTRIBUTING.md](CONTRIBUTING.md) to add an entry.

```bash
npm test           # run tests
npm run lint        # lint
npx tsc --noEmit    # typecheck
```

## Cloudflare migration

Cloudflare serves a static export of the public Next.js site. A small Worker handles admin identity, analytics and submissions. D1 stores analytics and the admin allowlist. Production runs on Cloudflare at `www.jevusecases.com`; apex redirects to that hostname. Vercel and Neon are retained as a frozen rollback origin during the retirement window.

```bash
npm run cf:build                  # Export public pages and share images
npm run cf:preview                # Run the Worker and assets locally
npm run cf:deploy:preview         # Deploy the prepared preview
npm run db:migrate:preview        # Apply preview D1 schema changes
npm run admin:d1 -- lookup <IP> preview
```

The build generates `.cloudflare-build/out` and `src/data/worker-projects.json`. Both are ignored. The original Next.js server remains available for the rollback period.

Preview excludes analytics writes and disables submissions. It uses an isolated D1 database. Production uses `wrangler.production.jsonc` with writes and submissions enabled. Production workers.dev is disabled; zone routes serve both public hostnames.

Admin access requires a signed Cloudflare Access token and an active D1 admin record on every request. Configure `ACCESS_ISSUER` and `ACCESS_AUD` for the Access application. Protect both `/admin` and `/api/admin`; direct Worker requests without a valid token fail closed. `/admin/login` redirects an authenticated administrator to `/admin`. Access handles email codes and logout.

Set `VISITOR_HASH_SECRET` and `GITHUB_SUBMIT_TOKEN` through Wrangler secrets. Preserve the existing visitor secret during migration so historical hashes remain consistent. Keep production credentials outside the repository and build directory.

```bash
npm run admin:d1 -- invite <email> production
npm run admin:d1 -- revoke <email> production
npm run admin:d1 -- delete-visitor <IP> production
```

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

`scripts/migration-data.ts` snapshots Neon in a consistent transaction, converts timestamps to UTC epoch microseconds, and checks per-table record hashes after import. `scripts/restore-neon.ts` reconciles D1 updates and deletions in a PostgreSQL transaction and revokes old sessions. Run rollback only while both hosts have writes disabled.

Cutover was verified at 2026-10-08T10:22:47Z. Retain the old Vercel deployment and Neon data until at least 2026-10-15T10:22:47Z. Delete only resources with confirmed JEV ownership.

## Sharing links

Add `?ref=` to a link you share (for example `https://www.jevusecases.com/?ref=newsletter`) and the admin traffic page can tell that source apart from others on the same site. Tags use letters, numbers, `-` and `_`, up to 40 characters.

## Contributing

Want to add a project to the site? See [CONTRIBUTING.md](CONTRIBUTING.md).
