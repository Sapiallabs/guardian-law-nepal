import {
  describeMigrationDatabaseTarget,
  loadMigrationEnvironment,
} from "../src/lib/migration-environment";

const target = describeMigrationDatabaseTarget(
  loadMigrationEnvironment().DATABASE_URL,
);

console.log("Drizzle migration target (no connection made):");
console.log(`Host: ${target.host}`);
console.log(`Port: ${target.port}`);
console.log(`Database: ${target.database}`);
