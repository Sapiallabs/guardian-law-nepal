# Guardian Law Nepal — Local MariaDB Verification Report

## Current status

**DATABASE NOT VERIFIED**

This status is intentionally conservative. The code and baseline were audited,
but no MariaDB or MySQL server is installed or listening locally, so no
database-backed migration, seed, integrity, search, Unicode, or build-and-E2E
verification could run.

## Environment audit (2026-08-30)

- Host: Windows 10 Home Single Language (version 2009).
- Node.js: `v24.16.0`; npm: `11.13.0`.
- Docker Desktop, Podman, WSL distributions, MySQL/MariaDB command-line tools,
  Windows MySQL/MariaDB services, and a listener on `127.0.0.1:3306`: absent.
- Chocolatey is installed. Its current `mariadb` package is version `12.3.3`.
- `.env` still points to the populated PostgreSQL source on port 5432 and was
  not changed. No `.env.local` exists. `.gitignore` ignores `.env*` except
  `.env.example`, so local credentials will remain untracked.
- The optional `compose.yaml` now targets MariaDB 10.11 with InnoDB,
  `utf8mb4`, and `utf8mb4_unicode_ci`; Docker remains unavailable on this host.

## MariaDB compatibility audit

The MySQL baseline uses 21 InnoDB tables, foreign keys, transactions,
`DATETIME(3)`, `CURRENT_TIMESTAMP(3)`, `JSON`, `CHECK`, `FULLTEXT`, and
`MATCH(...) AGAINST(...)`. These constructs are compatible with MariaDB 10.6+
for this application. The required operational caveat is that MariaDB stores
the `JSON` type as validated `LONGTEXT`, not MySQL's binary JSON. Guardian Law
uses these JSON fields as application metadata and does not depend on MySQL
binary-JSON ordering or row-based MySQL-to-MariaDB replication.

The full-text indexes are on InnoDB `VARCHAR`/`TEXT` columns and use
`MATCH(...) AGAINST(...)`, which MariaDB supports. Short section identifiers
such as `22A` retain the existing exact/prefix fallback because full-text token
length and stopword rules can exclude short terms. The selected
`utf8mb4_unicode_ci` collation avoids MySQL-8-only collation names and is
appropriate for Devanagari and rich-text content.

## Runtime compatibility

- Production/runtime floor from Next.js 16.3.3: Node.js `20.9.0`.
- Full installed development/test toolchain floor: Node.js `20.19.0` (an
  installed ESLint dependency requires it).
- Enforced project floor: Node.js `20.19.0`, npm `10`.
- Recommended current runtime: Node.js 24 LTS with its bundled npm. Node.js 22
  reached end of life on 2026-07-28; Node.js 20 reached end of life on
  2026-03-24.

## Required verification still pending

1. Create the isolated `guardian_law_nepal_test` database and application user.
2. Create an ignored `.env.local` pointed only at that database.
3. Apply the baseline and run `npm run db:seed`.
4. Run `npm run test:all`, including publication, legal-revision, amendment,
   repeal, 22A, multi-amendment, annotation/privacy, and MySQL search checks.
5. Run the Unicode/rich-text and transaction rollback checks against MariaDB.
6. Complete `npm run build` and `npm run test:e2e`.

## Completed non-database checks

- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm run test:unit` — passed: 10 files, 24 tests.
- `npm run build` — compiled and type-checked successfully, then stopped while
  collecting the auth route because the only present `.env` contains a
  PostgreSQL `DATABASE_URL`. The environment validator correctly rejects that
  URL rather than connecting to or altering PostgreSQL. A MariaDB-only
  `.env.local` is required before a production-build or E2E result can pass.

## Blocking condition and exact handoff

Installing MariaDB creates a Windows service and requires administrator
interaction. In an **elevated PowerShell** window, run:

```powershell
choco install mariadb --version=12.3.3 -y
```

For cPanel parity, first obtain the provider's exact MariaDB major/minor
version. If it is lower than 10.6, this project is not an eligible deployment
target. If it is 10.6 or later, install that same version locally from the
official MariaDB installer when possible, then return here. Do not use the
existing PostgreSQL `.env` for any of these checks.

After installation completes and the server is running, continue this task; the
test database, least-privilege user, ignored `.env.local`, migration, seed, and
full verification will be performed without touching PostgreSQL.
