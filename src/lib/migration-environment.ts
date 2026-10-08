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

/**
 * Resolves migration settings with the same database contract as the app.
 *
 * Values present in the process environment are deployment settings. If a
 * deployment provides any individual database field, all five must come from
 * that deployment environment; a local DATABASE_URL must never fill in the
 * gaps or override those values.
 */
export function resolveMigrationEnvironment(
  explicitEnvironment: EnvironmentInput,
  fallbackEnvironment: EnvironmentInput,
): EnvironmentInput {
  const explicitDatabaseUrl = explicitEnvironment.DATABASE_URL?.trim();
  const hasExplicitDatabaseParts = databasePartKeys.some(
    (key) => explicitEnvironment[key] !== undefined,
  );

  if (explicitDatabaseUrl) {
    return {
      ...fallbackEnvironment,
      DATABASE_URL: explicitDatabaseUrl,
    };
  }

  if (hasExplicitDatabaseParts) {
    return {
      ...fallbackEnvironment,
      // Do not allow a local DATABASE_URL to override cPanel's individual
      // database variables. Undefined values intentionally make a partial
      // production configuration fail validation rather than mixing targets.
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

  // .env.local remains convenient for local development, but it must not
  // replace cPanel variables supplied to the running process.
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

export function getMigrationDatabaseTarget(environment: EnvironmentInput) {
  return describeMigrationDatabaseTarget(
    parseEnvironment(environment).DATABASE_URL,
  );
}
