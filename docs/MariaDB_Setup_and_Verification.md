# Guardian Law Nepal — MariaDB Setup and Verification

## Active architecture

- Database: MariaDB.
- ORM: Drizzle ORM using the MySQL dialect.
- Driver: `mysql2`.
- Storage: InnoDB with `utf8mb4` and `utf8mb4_unicode_ci`.
- Search: MariaDB FULLTEXT (`MATCH(...) AGAINST(...)`) plus the indexed
  exact/prefix section-number fallback for short identifiers such as `22A`.
- Deployment: cPanel-compatible Node.js and MariaDB. Docker is optional and is
  never a production requirement.

MariaDB is the sole active database target. PostgreSQL migration files and the
former development environment are archived only; no active command loads or
uses them.

The schema feature floor is MariaDB 10.2.7 because it emits `JSON` plus
enforced `CHECK` constraints. Use MariaDB 10.6+ for cPanel deployments; do not
deploy to an end-of-life 10.2 server.

## Local environment

Create an ignored `.env.local` from `.env.example`. Use only the dedicated
MariaDB application account and the isolated `guardian_law_nepal_test`
database. Do not use MariaDB root from the application.

```env
DATABASE_URL=mysql://guardian_law_test:URL_ENCODED_PASSWORD@127.0.0.1:3306/guardian_law_nepal_test
APP_URL=http://localhost:3000
AUTH_SECRET=replace-with-at-least-32-random-characters
```

Check that the file is ignored before adding credentials:

```powershell
git check-ignore .env.local
```

The Drizzle, seed, and verification command-line entry points explicitly load
`.env.local`, so they cannot silently fall back to the archived PostgreSQL
environment.

## Fresh database workflow

```powershell
npm run db:migrate
npm run db:seed
npm run test:all
npm run build
npm run test:e2e
```

The baseline is `drizzle-mysql/0000_mysql_baseline.sql`. It establishes the
complete fresh schema; do not run anything under `archive/`.
