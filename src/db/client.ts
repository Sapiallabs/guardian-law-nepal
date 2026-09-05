import "server-only";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { createPool } from "mysql2/promise";
import { getServerEnvironment } from "@/lib/env.server";
import * as schema from "./schema";

export function createDatabaseClient(
  databaseUrl = getServerEnvironment().DATABASE_URL,
) {
  const { DATABASE_POOL_LIMIT } = getServerEnvironment();
  const client = createPool({
    uri: databaseUrl,
    connectionLimit: DATABASE_POOL_LIMIT,
    waitForConnections: true,
    queueLimit: 0,
    timezone: "Z",
  });

  return drizzle({
    client,
    mode: "default",
    schema,
  });
}

export type DatabaseClient = ReturnType<typeof createDatabaseClient>;

const globalForDatabase = globalThis as unknown as {
  guardianLawDatabase?: DatabaseClient;
};

export function getDatabase(): DatabaseClient {
  globalForDatabase.guardianLawDatabase ??= createDatabaseClient();
  return globalForDatabase.guardianLawDatabase;
}

export async function verifyDatabaseConnection(): Promise<void> {
  await getDatabase().execute(sql.raw("SELECT 1"));
}
