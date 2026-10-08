import { z } from "zod";

export const MINIMUM_AUTH_SECRET_LENGTH = 48;
const MINIMUM_AUTH_SECRET_UNIQUE_CHARACTERS = 16;

const authSecretSchema = z
  .string()
  .min(
    MINIMUM_AUTH_SECRET_LENGTH,
    `AUTH_SECRET must be at least ${MINIMUM_AUTH_SECRET_LENGTH} characters.`,
  )
  .refine(
    (value) => new Set(value).size >= MINIMUM_AUTH_SECRET_UNIQUE_CHARACTERS,
    "AUTH_SECRET must be generated from a high-entropy source.",
  );

const mysqlUrlSchema = z
  .string()
  .url()
  .refine(
    (value) => value.startsWith("mysql://"),
    "DATABASE_URL must use a MySQL connection URL.",
  );

const environmentInputSchema = z.object({
  DATABASE_URL: z.string().optional(),
  DATABASE_HOST: z.string().trim().min(1).optional(),
  DATABASE_PORT: z.coerce.number().int().min(1).max(65_535).optional(),
  DATABASE_NAME: z.string().trim().min(1).optional(),
  DATABASE_USER: z.string().trim().min(1).optional(),
  DATABASE_PASSWORD: z.string().optional(),
  DATABASE_POOL_LIMIT: z.coerce.number().int().min(1).max(20).optional().default(5),
  APP_URL: z.string().url().default("http://localhost:3000"),
  AUTH_SECRET: authSecretSchema.optional(),
});

function databaseUrlFromParts(environment: z.infer<typeof environmentInputSchema>): string {
  const url = new URL("mysql://localhost");
  url.username = environment.DATABASE_USER!;
  url.password = environment.DATABASE_PASSWORD ?? "";
  url.hostname = environment.DATABASE_HOST!;
  url.port = String(environment.DATABASE_PORT ?? 3306);
  url.pathname = environment.DATABASE_NAME!;
  return url.toString();
}

export const serverEnvironmentSchema = environmentInputSchema
  .superRefine((environment, context) => {
    const databaseUrl = environment.DATABASE_URL?.trim();
    if (databaseUrl) {
      const result = mysqlUrlSchema.safeParse(databaseUrl);
      if (!result.success) {
        context.addIssue({
          code: "custom",
          path: ["DATABASE_URL"],
          message: "DATABASE_URL must use a MySQL connection URL.",
        });
      }
      return;
    }

    for (const key of ["DATABASE_HOST", "DATABASE_NAME", "DATABASE_USER"] as const) {
      if (!environment[key]) {
        context.addIssue({
          code: "custom",
          path: [key],
          message: "Provide DATABASE_URL or all DATABASE_HOST, DATABASE_NAME, and DATABASE_USER values.",
        });
      }
    }
  })
  .transform((environment) => ({
    ...environment,
    DATABASE_URL: environment.DATABASE_URL?.trim() || databaseUrlFromParts(environment),
  }));

export type ServerEnvironment = z.infer<typeof serverEnvironmentSchema>;

export type EnvironmentInput = Record<string, string | undefined>;

export function parseEnvironment(environment: EnvironmentInput): ServerEnvironment {
  return serverEnvironmentSchema.parse({
    DATABASE_URL: environment.DATABASE_URL,
    DATABASE_HOST: environment.DATABASE_HOST,
    DATABASE_PORT: environment.DATABASE_PORT,
    DATABASE_NAME: environment.DATABASE_NAME,
    DATABASE_USER: environment.DATABASE_USER,
    DATABASE_PASSWORD: environment.DATABASE_PASSWORD,
    DATABASE_POOL_LIMIT: environment.DATABASE_POOL_LIMIT,
    APP_URL: environment.APP_URL,
    AUTH_SECRET: environment.AUTH_SECRET,
  });
}
