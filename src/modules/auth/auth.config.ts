import "server-only";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";
import { nextCookies } from "better-auth/next-js";
import { getDatabase } from "@/db/client";
import * as schema from "@/db/schema";
import { getServerEnvironment } from "@/lib/env.server";

export function createAuthConfiguration({
  allowRegistration,
  includeNextCookies,
}: {
  allowRegistration: boolean;
  includeNextCookies: boolean;
}) {
  const environment = getServerEnvironment();

  if (!environment.AUTH_SECRET) {
    throw new Error("AUTH_SECRET must be set before authentication can be used.");
  }

  return betterAuth({
    appName: "Guardian Learning Hub",
    baseURL: environment.APP_URL,
    secret: environment.AUTH_SECRET,
    database: drizzleAdapter(getDatabase(), {
      provider: "mysql",
      schema,
    }),
    advanced: {
      database: {
        generateId: "uuid",
      },
    },
    user: {
      modelName: "users",
    },
    session: {
      modelName: "sessions",
    },
    account: {
      modelName: "accounts",
    },
    verification: {
      modelName: "verifications",
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      disableSignUp: !allowRegistration,
    },
    plugins: includeNextCookies ? [nextCookies()] : [],
  });
}
