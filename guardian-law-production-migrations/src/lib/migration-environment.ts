import { config } from "dotenv";

import {
  parseEnvironment,
  type EnvironmentInput,
  type ServerEnvironment,
} from "./env";

const databasePartKeys = [
  "DATABASE_HOST",
  "DATABASE_PORT",
  "DATABASE_NAME",
  "DATABASE_USER",
  "DATABASE_PASSWORD",
] as const;

export function resolveMigrationEnvironment(
  explicitEnvironment: EnvironmentInput,
  fallbackEnvironment: EnvironmentInput,
): EnvironmentInput {
  const explicitDatabaseUrl = explicitEnvironment.DATABASE_URL?.trim();
  const hasExplicitDatabaseParts = databasePartKeys.some(
    (key) => explicitEnvironment[key] !== undefined,
  );

  if (explicitDatabaseUrl) {
    return { ...fallbackEnvironment, DATABASE_URL: explicitDatabaseUrl };
  }

  if (hasExplicitDatabaseParts) {
    return {
      ...fallbackEnvironment,
      DATABASE_URL: undefined,
      DATABASE_HOST: explicitEnvironment.DATABASE_HOST,
      DATABASE_PORT: explicitEnvironment.DATABASE_PORT,
      DATABASE_NAME: explicitEnvironment.DATABASE_NAME,
      DATABASE_USER: explicitEnvironment.DATABASE_USER,
      DATABASE_PASSWORD: explicitEnvironment.DATABASE_PASSWORD,
    };
  }

  return fallbackEnvironment;
}

export function loadMigrationEnvironment(): ServerEnvironment {
  const explicitEnvironment = { ...process.env };
  config({ path: ".env.local", override: false, quiet: true });
  return parseEnvironment(
    resolveMigrationEnvironment(explicitEnvironment, process.env),
  );
}

export function describeMigrationDatabaseTarget(databaseUrl: string) {
  const url = new URL(databaseUrl);
  return {
    host: url.hostname,
    port: url.port || "3306",
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
  };
}
