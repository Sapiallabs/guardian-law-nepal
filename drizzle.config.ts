import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";
import { parseEnvironment } from "./src/lib/env";

config({ path: ".env.local", override: true });

const { DATABASE_URL } = parseEnvironment(process.env);

export default defineConfig({
  dialect: "mysql",
  schema: "./src/db/schema.ts",
  out: "./drizzle-mysql",
  dbCredentials: {
    url: DATABASE_URL,
  },
});
