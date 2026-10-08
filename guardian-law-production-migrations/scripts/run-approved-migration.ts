import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { createConnection, type Connection } from "mysql2/promise";

import {
  describeMigrationDatabaseTarget,
  loadMigrationEnvironment,
} from "../src/lib/migration-environment";

const migrationsTable = "__drizzle_migrations";
const migrationsFolder = resolve(process.cwd(), "drizzle-mysql");

type JournalEntry = {
  idx: number;
  when: number;
  tag: string;
  breakpoints: boolean;
};

type MigrationJournal = {
  entries: JournalEntry[];
};

type MigrationHistoryRow = {
  hash: string;
  created_at: number | string;
};

async function readMigrationJournal(): Promise<MigrationJournal> {
  return JSON.parse(
    await readFile(resolve(migrationsFolder, "meta", "_journal.json"), "utf8"),
  ) as MigrationJournal;
}

async function readMigrationHistory(
  connection: Connection,
): Promise<MigrationHistoryRow[]> {
  const [rows] = await connection.query(
    `SELECT \`hash\`, \`created_at\` FROM \`${migrationsTable}\` ORDER BY \`created_at\` ASC`,
  );

  if (!Array.isArray(rows)) {
    throw new Error(`Could not read ${migrationsTable} migration history.`);
  }

  return rows as MigrationHistoryRow[];
}

function printMigrationPlan(
  journal: MigrationJournal,
  history: MigrationHistoryRow[],
) {
  const lastMigration = history.at(-1);
  const lastMigrationTimestamp = lastMigration
    ? Number(lastMigration.created_at)
    : undefined;
  const pending = journal.entries.filter(
    (entry) =>
      lastMigrationTimestamp === undefined || entry.when > lastMigrationTimestamp,
  );

  console.log(`Migration folder: ${migrationsFolder}`);
  console.log(`Migration table: ${migrationsTable}`);
  console.log(`Journal entries found: ${journal.entries.length}`);
  console.log(`Database history rows found: ${history.length}`);
  console.log(
    lastMigrationTimestamp === undefined
      ? "Latest database migration timestamp: none"
      : `Latest database migration timestamp: ${lastMigrationTimestamp}`,
  );

  if (pending.length === 0) {
    console.log("Pending migrations detected: none");
  } else {
    console.log(`Pending migrations detected: ${pending.length}`);
    for (const migration of pending) {
      console.log(`- ${migration.tag} (${migration.when})`);
    }
  }

  return pending;
}

async function main() {
  const { DATABASE_URL } = loadMigrationEnvironment();
  const target = describeMigrationDatabaseTarget(DATABASE_URL);

  if (
    target.host !== "localhost" ||
    target.port !== "3306" ||
    target.database !== "aksccomn_guardianlaw"
  ) {
    throw new Error(
      "Refusing to migrate an unexpected database target. Run `npm run db:target` and correct cPanel variables first.",
    );
  }

  let approvedTarget: unknown;
  try {
    approvedTarget = JSON.parse(
      await readFile(".migration-target-approved.json", "utf8"),
    );
  } catch {
    throw new Error(
      "Run `npm run db:target` successfully before `npm run db:migrate`.",
    );
  }

  if (JSON.stringify(approvedTarget) !== JSON.stringify(target)) {
    throw new Error(
      "Migration target changed after approval. Run `npm run db:target` again before migrating.",
    );
  }

  const journal = await readMigrationJournal();
  const migrationFiles = readMigrationFiles({
    migrationsFolder,
    migrationsTable,
  });

  if (migrationFiles.length !== journal.entries.length) {
    throw new Error(
      "The migration journal and SQL migration files do not have the same number of entries.",
    );
  }

  console.log(
    `Approved migration target: ${target.host}:${target.port}/${target.database}`,
  );
  console.log("Drizzle ORM migration engine: 0.45.2");

  const connection = await createConnection(DATABASE_URL);
  try {
    const historyBefore = await readMigrationHistory(connection);
    const pending = printMigrationPlan(journal, historyBefore);

    if (pending.length === 0) {
      console.log("No Drizzle migration command was executed because no migrations are pending.");
      return;
    }

    console.log("Executing pending migrations with drizzle-orm/mysql2/migrator...");
    await migrate(drizzle(connection), {
      migrationsFolder,
      migrationsTable,
    });
    console.log("Drizzle migration call completed successfully.");

    const historyAfter = await readMigrationHistory(connection);
    const appliedTimestamps = new Set(
      historyAfter.map((migration) => Number(migration.created_at)),
    );
    const missing = pending.filter(
      (migration) => !appliedTimestamps.has(migration.when),
    );

    if (missing.length > 0) {
      throw new Error(
        `Drizzle returned without recording all pending migrations: ${missing.map((migration) => migration.tag).join(", ")}`,
      );
    }

    console.log(
      `Verified migration history after execution: ${historyAfter.length} row(s).`,
    );
  } finally {
    await connection.end();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
