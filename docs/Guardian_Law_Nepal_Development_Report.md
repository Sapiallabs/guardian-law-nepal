# Guardian Law Nepal — Development Report

## Executive summary

Guardian Law Nepal is a modular legal-reference workspace for curated Nepalese legislation. The implemented MVP supports authenticated role-based content entry, immutable published revisions, published-law reading/search, private revision-specific highlights, bookmarks/recent views, structured amendment records/actions, and related-section links.

## Stack and architecture

Next.js 16 App Router, TypeScript, Tailwind CSS, MariaDB, Drizzle ORM's MySQL dialect, mysql2, Better Auth, Tiptap, Zod, Vitest, Playwright, and optional Docker tooling are used in a modular monolith. Feature modules keep server-only database and authorization work separate from route/UI code.

```mermaid
flowchart LR
  UI[Next.js UI] --> Actions[Server actions]
  Actions --> Services[Legal/Auth services]
  Services --> DB[(MariaDB)]
  DB --> Reader[Published-pointer reader/search]
```

## Data and revision model

`laws → chapters → sections` is the only legal hierarchy. Section UUIDs are permanent while displayed numbers may change. `section_revisions` stores draft and immutable published content; `sections.current_published_revision_id` is the sole current-law pointer. Private annotations reference an exact published revision and are not migrated.

Core supporting tables include authentication/RBAC tables, `amendments`, `amendment_actions`, `section_links`, `annotations`, `annotation_comments`, `bookmarks`, and `recent_views`. The MariaDB baseline establishes these tables, constraints, FULLTEXT indexes for searchable published content, revision classification metadata, and per-annotation comments. Older PostgreSQL migrations are archived and are not executed by the application.

## Amendment and links

Amendments record law-level metadata and ADD, MODIFY, REPLACE, REPEAL, and RENUMBER actions. ADD creates a new section identity; MODIFY/REPLACE create/reuse a copied draft; REPEAL retains the section with `REPEALED` status; RENUMBER changes display number only. Publication remains the existing locked publishing transaction. Published history exposes legal changes without presenting correction-only editorial fixes as amendments. Section links use permanent source/target IDs, survive renumbering, and resolve cross-Act reader URLs through the target Act slug.

## Security and RBAC

All mutations validate input and enforce server-side permissions. Super Admin receives all permissions; Content Editor can manage laws, publishing, amendments, and links; General User reads published law and owns only their private workspace data. Annotation operations always include authenticated user ID in the database predicate; administrators have no general annotation-reading privilege. Tiptap JSON is rendered as components rather than injected HTML.

## Routes

- Admin: `/admin/users`, `/admin/roles`, `/admin/roles/permissions`, `/admin/laws`, `/admin/laws/[lawId]/amendments`
- Reader: `/laws`, `/laws/[lawSlug]`, stable section/history/revision routes
- Research: `/search`, `/dashboard`

## Local and production setup

Copy `.env.example` to `.env`; set a MySQL `DATABASE_URL` or the documented separate connection variables, `APP_URL`, and a high-entropy `AUTH_SECRET`; run `npm install`, `npm run db:migrate`, `npm run db:seed`, and `npm run dev`. Production uses MySQL 8.0.16+ (preferably 8.4 LTS) and does not depend on Docker. Apply migrations before start only to an empty MySQL database or through the controlled data-conversion procedure. Retain source materials outside the database, rotate secrets, and never rewrite applied migrations. See [the MySQL migration report](MySQL_Migration_Report.md) for cPanel deployment, backup, validation, and rollback requirements.

## Verification and limitations

Lint, typecheck, unit tests, MySQL-backed publication/research/section-link/amendment/search integration checks, migrations on an empty test database, and production builds are the final verification gates. Windows/OneDrive can transiently lock `.next`; if this produces an `EPERM` build error, stop stale Node/dev-server processes and re-run `npm run build`.

Deferred: AI/RAG/vector search, OCR, PDF parsing, automatic amendment interpretation, social/editorial features, advanced diffs, analytics, and deep clause entities.
