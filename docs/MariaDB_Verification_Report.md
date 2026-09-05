# Guardian Law Nepal — MariaDB Verification Report

## Result

**Local MariaDB 12.3.3 compatibility: VERIFIED**

This is a local verification result only. It does **not** prove compatibility
with the eventual cPanel MariaDB version; that version must be identified and
checked before deployment.

## Active architecture

| Item | Verified value |
| --- | --- |
| Database | MariaDB 12.3.3-MariaDB at `127.0.0.1:3306` |
| Isolated database | `guardian_law_nepal_test` |
| Application account | `guardian_law_test` (not root) |
| ORM / dialect | Drizzle ORM, MySQL dialect |
| Driver | `mysql2` |
| Storage engine | 21/21 application tables use InnoDB |
| Character set / collation | 21/21 application tables use `utf8mb4` / `utf8mb4_unicode_ci` |
| Migration status | One Drizzle migration record; baseline applied successfully |
| Foreign keys / unique indexes | 53 / 33 |
| FULLTEXT indexes | 3: law title/short title, section title, revision legal text |
| UUID / timestamp fields | 72 `varchar(36)` UUID fields; 48 `DATETIME(3)` fields |
| JSON | Three JSON payload columns stored by MariaDB as `LONGTEXT`; five `JSON_VALID` constraints enforce valid JSON |
| Current-revision relationship | `sections.current_published_revision_id` references `section_revisions.id` |
| Fresh RBAC seed | 3 roles, 9 permissions, 1 local Super Admin |

The JSON representation is expected: MariaDB implements `JSON` as validated
`LONGTEXT`, rather than MySQL binary JSON. The app stores Tiptap and metadata
payloads without depending on MySQL binary-JSON comparison semantics.

## PostgreSQL removal

- No direct `postgres` runtime dependency remains (`npm ls postgres --omit=dev`
  is empty).
- Active database code uses `mysql2` and Drizzle's MySQL dialect only.
- The active PostgreSQL environment was renamed to ignored
  `.env.postgresql-archive`; development, seed, Drizzle, and verification
  commands load `.env.local`.
- Legacy PostgreSQL migrations were moved to `archive/drizzle-postgresql/` and
  are not referenced by current migration commands or deployment.
- The former PostgreSQL migration report and pre-reset verification report were
  moved to `archive/`. Active documentation now names MariaDB as the sole
  runtime, test, and deployment target.

## Tests

| Command or verification | Result |
| --- | --- |
| `npm run db:generate` | PASS — 21 tables; no schema drift |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm run test:unit` | PASS — 10 files, 24 tests |
| `npm run db:migrate` | PASS |
| `npm run db:seed` | PASS — RBAC and local Super Admin seeded |
| `npm run test:publication` | PASS |
| `npm run test:research` | PASS |
| `npm run test:links` | PASS |
| `npm run test:amendments` | PASS |
| `npm run test:search` | PASS |
| `npm run test:mariadb` | PASS — expanded fresh-data MariaDB verifier |
| `npm run test:integration` | PASS — includes all database verifiers above |
| `npm run build` | PASS |
| `npm run test:e2e` | PASS — 3 Playwright tests |

## Legal workflow results

| Workflow | Result |
| --- | --- |
| Super Admin provisioning, role assignment, and email/password login | PASS |
| Act, chapters, and sections | PASS |
| Draft save, first publication, current pointer, and historical Revision 1 | PASS |
| Revision 2 with immutable historical Revision 1 | PASS |
| ADD Section 22A and order `22 → 22A → 23` | PASS |
| Permanent identity of Sections 22 and 23 | PASS |
| MODIFY / REPLACE / REPEAL / RENUMBER | PASS |
| Multiple amendment years and amendment-list ordering | PASS |
| Private highlights/comments tied to a historical revision | PASS |
| Cross-user privacy and no implicit Super Admin annotation access | PASS |
| Bookmarks and structured section links | PASS |
| Act title, section title, legal-text, and exact `22A` search | PASS |
| Unpublished-draft exclusion from public search | PASS |
| Nepali/Devanagari and Tiptap JSON round trip | PASS |
| Failed multi-step amendment publication rolls back fully | PASS |

## Compatibility audit

The schema requires MariaDB's InnoDB foreign keys/transactions, FULLTEXT,
fractional `DATETIME(3)`, `JSON`, and enforced `CHECK` constraints. The schema
feature floor is **MariaDB 10.2.7**: the JSON alias is required by the emitted
baseline, while enforced `CHECK` constraints are available from MariaDB 10.2.1.
The practical cPanel deployment target remains **MariaDB 10.6+**, not the
unsupported 10.2 series.

MariaDB FULLTEXT supports the baseline's `MATCH(...) AGAINST(...)` indexes on
InnoDB text columns. Very short terms are intentionally handled by the regular
indexed section-number equality/prefix fallback because InnoDB full-text token
rules exclude short words. See the [MariaDB JSON documentation](https://mariadb.com/docs/server/reference/data-types/string-data-types/json), [constraint documentation](https://mariadb.com/docs/server/reference/sql-statements/data-definition/constraint), and [FULLTEXT overview](https://mariadb.com/docs/server/ha-and-performance/optimization-and-tuning/optimization-and-indexes/full-text-indexes/full-text-index-overview).

## Pre-deployment note

Better Auth warned that the local `AUTH_SECRET` appears low entropy. This did
not affect functional verification, but production must use a newly generated,
high-entropy secret. Also obtain the cPanel host's exact MariaDB version and
confirm it is at least 10.6 before deploying.

DATABASE VERIFIED — READY FOR CPANEL PRE-DEPLOYMENT
