import { defineConfig } from "drizzle-kit";
import { loadMigrationEnvironment } from "./src/lib/migration-environment";

const { DATABASE_URL } = loadMigrationEnvironment();

export default defineConfig({
  dialect: "mysql",
  schema: "./src/db/schema.ts",
  out: "./drizzle-mysql",
  dbCredentials: {
    url: DATABASE_URL,
  },
});
