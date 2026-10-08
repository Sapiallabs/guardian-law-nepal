import { writeFile } from "node:fs/promises";

import {
  describeMigrationDatabaseTarget,
  loadMigrationEnvironment,
} from "../src/lib/migration-environment";

const expectedTarget = {
  host: "localhost",
  port: "3306",
  database: "aksccomn_guardianlaw",
};

async function main() {
  const target = describeMigrationDatabaseTarget(
    loadMigrationEnvironment().DATABASE_URL,
  );

  console.log("Drizzle migration target (no connection made):");
  console.log(`Host: ${target.host}`);
  console.log(`Port: ${target.port}`);
  console.log(`Database: ${target.database}`);

  const targetIsApproved =
    target.host === expectedTarget.host &&
    target.port === expectedTarget.port &&
    target.database === expectedTarget.database;

  if (!targetIsApproved) {
    throw new Error(
      `Migration target was not approved. Expected ${JSON.stringify(expectedTarget)}; received ${JSON.stringify(target)}. Confirm cPanel DATABASE_HOST, DATABASE_PORT, and DATABASE_NAME before continuing.`,
    );
  }

  await writeFile(
    ".migration-target-approved.json",
    `${JSON.stringify(target)}\n`,
    { encoding: "utf8", mode: 0o600 },
  );

  console.log("Target approved for this migration package.");
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
