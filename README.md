# Guardian Law Nepal

Guardian Law Nepal is a structured professional legal-reference workspace for
Nepalese legislation. It is being developed as a modular monolith that will
eventually support curated laws, historical revisions, private research
annotations, role-based access, and MariaDB full-text search.

This repository implements the complete MVP Milestones 1–12: project setup,
data-driven roles and permissions, legal content entry, immutable publication,
the reader and search, private research workspace features, amendment records,
related-section links, and production-readiness documentation. It includes
email/password sign-in, a Super Admin administration area, custom data-driven
RBAC, and protected server pages/actions/routes. AI, semantic search, OCR,
automated amendment interpretation, and shared editorial features remain out of
scope.

The original MVP product specification is retained at
docs/Guardian_Law_Nepal_Project_Source.docx. Its original PostgreSQL technical
direction is historical only. The active database direction and local setup are
in [the MariaDB setup guide](docs/MariaDB_Setup_and_Verification.md).

## Approved stack

- Next.js App Router and TypeScript
- Tailwind CSS v4 and shadcn/ui
- MariaDB and Drizzle ORM's MySQL dialect
- Better Auth (email/password) and custom data-driven RBAC
- Zod environment validation
- Vitest and Playwright
- cPanel-compatible Node.js deployment, with optional Docker tooling for local use

## Prerequisites

- Node.js 20.19+ (Node.js 24 LTS recommended) and npm 10+ (enforced in `package.json`)
- MariaDB 10.6+ with InnoDB, `utf8mb4`, and `utf8mb4_unicode_ci`; MySQL 8.0.16+ is also supported
- Docker Desktop is optional for the local MariaDB service and is not required in production

## Install and configure

Install dependencies:

    npm install

Create a local MariaDB environment file:

    Copy-Item .env.example .env.local

On macOS or Linux:

    cp .env.example .env.local

Set either `DATABASE_URL=mysql://USERNAME:PASSWORD@HOST:3306/DATABASE` or the
complete `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USER`, and
`DATABASE_PASSWORD` set shown in `.env.example`. `APP_URL` is the canonical
local application URL. Set `AUTH_SECRET` to a generated, high-entropy value of
at least 48 characters before starting the application. For example:

    node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"

`DATABASE_POOL_LIMIT` defaults to 5 and must stay within the host's MySQL
connection quota. To create the first Super Admin,
temporarily set all three `BOOTSTRAP_SUPER_ADMIN_*` variables in `.env.local`.

## Local MariaDB

The included `compose.yaml` starts only MariaDB 10.11 with InnoDB, `utf8mb4`, and
`utf8mb4_unicode_ci`; it is for local development only:

    docker compose up -d db

Its defaults match `.env.example`. To stop it while preserving data:

    docker compose down

## Database migrations and legacy data

Drizzle reads `DATABASE_URL` from `.env.local` through the Zod-validated
environment configuration. After `.env.local` is configured, use:

    npm run db:generate
    npm run db:migrate
    npm run db:studio

Milestone 2 provides Better Auth's `users`, `sessions`, `accounts`, and
`verifications` tables, plus `roles`, `permissions`, `user_roles`, and
`role_permissions`. All primary and relationship identifiers are UUIDs.

Milestones 3–5 add `laws`, `chapters`, `sections`, and `section_revisions`.
Sections have permanent UUID identities; their displayed section numbers remain
mutable metadata. Legal text is stored as Tiptap JSON plus server-extracted
`content_text` on a revision. `/admin/laws` is available only to Content Editors
and Super Admins.

The legacy PostgreSQL migrations are archived under
`archive/drizzle-postgresql/` for traceability only. They are not used by
Drizzle, runtime code, development commands, or deployment. Start fresh with
the MariaDB baseline in `drizzle-mysql/`.

## Publication workflow (Milestone 5)

`laws:publish` is granted to Super Admin and Content Editor for the approved
MVP. The publish Server Action rechecks this permission, validates the submitted
section/revision relationship, and runs an atomic MySQL transaction. It
marks the DRAFT revision `PUBLISHED`, records the authenticated publisher and
timestamp, then updates `sections.current_published_revision_id`. The pointer is
the sole current-law lookup; it never falls back to a newer draft or maximum
revision number.

Published content is immutable: the only save path updates rows whose status is
`DRAFT`. After publication, use **Start a new draft** in the section workspace.
It creates one next-numbered DRAFT copied from the current published revision;
the section row is locked and an existing draft is re-used, so concurrent editors
cannot create duplicate active drafts. Publishing has a browser confirmation and
an optional change note. No schema migration is required for Milestone 5 because
the publication metadata and current pointer already exist.

Manual check: sign in as a Content Editor or Super Admin, create a section,
enter non-empty legal text, save, choose **Publish revision**, confirm, then
verify the published state. Choose **Start a new draft**, edit and save it; the
earlier published revision remains unchanged. The Law Reader is implemented in
the following milestones, and it never returns legal draft content.

## Reader, search, private workspace, amendments, and links (Milestones 6–11)

Authenticated users with `law:read-published` use `/laws`, `/laws/[lawSlug]`,
and stable UUID section URLs at `/laws/[lawSlug]/sections/[sectionId]`. Reader
and search queries join only through `sections.current_published_revision_id`;
draft revisions are excluded from library, direct reader, history, and search
results. Published history is available under the section history route, and an
older revision is clearly labelled historical.

`/search?q=` searches Act metadata, section number/title, and current published
`content_text`. MySQL FULLTEXT indexes support Act/title and published legal-text
matches through `MATCH(...) AGAINST(...)`; exact and prefix section-number
matches use a normal indexed fallback so identifiers such as `22A` remain
reliable.

Annotations are private, revision-specific highlights with optional notes. Their
stored text offsets are anchored to the immutable `section_revision_id`; they
are never copied to a new revision. Every annotation operation scopes by the
authenticated user ID. Administrators have no general right to read another
user's annotation content. `/dashboard` shows only the signed-in user's
bookmarks and recent views. Bookmarks and recent views are unique per user and
section.

After pulling these changes run `npm run db:migrate`, then use `npm run
test:research` for the private-workspace/draft-isolation integration check.

The reader is a persistent Act workspace: `/laws/[lawSlug]` redirects to a
published section and `/laws/[lawSlug]/sections/[sectionId]` keeps the Act
contents visible on desktop while the selected section changes. On mobile, the
contents are available from a responsive control. Related provisions are stored
as permanent source/target section relationships and may link to another Act;
the reader resolves the target Act slug for the stable destination URL.

Use **Admin → Acts → Amendments** to record ADD, MODIFY, REPLACE, REPEAL, and
RENUMBER actions. An amendment action may create or prepare a draft, but only
the existing publish transaction can make that revision current. In a selected
section's administrative workspace, **Related provisions** lets authorized
editors create or remove stored section links.

Generate and apply the migration, then seed the fixed role and permission
catalogue:

    npm run db:generate
    npm run db:migrate
    npm run db:seed

The seed is idempotent. It always ensures roles/permissions/mappings and only
creates or promotes the bootstrap Super Admin when all bootstrap environment
values are supplied. Remove the initial password from your environment after
setup.

The server-only database access pattern is in src/db/client.ts. Future server
components, actions, and route handlers should call getDatabase() rather than
creating a separate backend service.

## Development and quality checks

Start the development server:

    npm run dev

Create a production build:

    npm run build

Run linting:

    npm run lint

Run TypeScript checking:

    npm run typecheck

Run unit tests:

    npm run test:unit

Run database-backed regression checks (requires a configured database and an
existing local user):

    npm run test:publication
    npm run test:research
    npm run test:links
    npm run test:amendments
    npm run test:search

To run the database-backed checks together:

    npm run test:integration

Run database migrations only against the empty MariaDB test/staging database.
The active baseline is a fresh-start schema; do not use archived database
artifacts as a migration-test target.

Run the authenticated Playwright regression suite:

    npx playwright install chromium
    npm run test:e2e

The test command creates a production build with a process-only generated auth
secret, seeds three disposable role fixtures into a loopback database whose name
includes `test`, starts the standalone server, and always removes those fixtures
afterward. It never reads or changes a real user password.

## cPanel deployment and optional Docker build

Production does not require Docker. cPanel must provide Node.js 20.19+ (24 LTS
recommended), npm 10+, and MariaDB 10.6+ or MySQL 8.0.16+. Deploy the prepared
standalone release rather than asking Passenger to run a development command:

1. On a trusted build machine, configure the production environment values and
   run `npm ci`, `npm run db:migrate`, and `npm run build`. Migrations must
   finish before application traffic reaches the new release.
2. Upload the repository's `app.js` and the complete generated
   `.next/standalone/` directory to the cPanel application root. The build's
   standalone preparation copies required static assets into that directory;
   do not omit its nested `.next/static` files.
3. In cPanel's **Setup Node.js App**, set the application root to that release
   directory and the startup file to `app.js` (not `npm run start`). Set the
   host-managed `PORT`; the wrapper loads `.next/standalone/server.js`.
4. Set secrets in the cPanel environment interface, never in the uploaded
   release: `DATABASE_URL` (or the complete `DATABASE_HOST`, `DATABASE_PORT`,
   `DATABASE_NAME`, `DATABASE_USER`, and `DATABASE_PASSWORD` set), `APP_URL`
   with the final HTTPS origin, `AUTH_SECRET` generated at 48+ high-entropy
   characters, and a conservative `DATABASE_POOL_LIMIT`. Add bootstrap values
   only for the one-time initial administrator setup, then remove them.
5. Restart the Node application from cPanel and verify the HTTPS home page,
   sign-in, and authenticated Library. Keep PDFs/uploads in persistent private
   storage outside the application release directory, and confirm the hosting
   provider's Node proxy/Passenger model and MySQL connection quota.

Build and migration commands need the full trusted source checkout and database
credentials; do not run them from the public standalone release directory.

Docker remains an optional local or CI packaging path. The Dockerfile uses
Next.js standalone output and runs as an unprivileged user:

    docker build -t guardian-law-nepal .
    docker run --rm -p 3000:3000 --env-file .env guardian-law-nepal

## Project layout

    src/app/              App Router shell, metadata, and route-state UI
    src/components/       Shared layout and shadcn/ui primitives
    src/db/               Drizzle schema entrypoint and database client
    src/lib/              Environment parsing and shared utilities
    tests/unit/           Vitest coverage for shared fundamentals
    tests/e2e/            Playwright browser smoke coverage
    docs/                 Controlling product specification

The `src/modules/auth/` module owns session lookup, authorization, role seeding,
and user provisioning. Every protected page, Server Action, and Route Handler
checks authorization on the server; UI visibility is not the security boundary.
Private annotation queries additionally scope by the authenticated user ID, so a
Super Admin does not gain access to another user's annotation content.
