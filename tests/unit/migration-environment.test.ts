import { describe, expect, it } from "vitest";

import {
  getMigrationDatabaseTarget,
  resolveMigrationEnvironment,
} from "@/lib/migration-environment";

const localEnvironment = {
  DATABASE_URL: "mysql://local_user:local_password@localhost:3306/local_guardian_law",
};

describe("migration database environment", () => {
  it("uses an explicit DATABASE_URL ahead of individual database variables", () => {
    const target = getMigrationDatabaseTarget(
      resolveMigrationEnvironment(
        {
          DATABASE_URL:
            "mysql://production_user:production_password@db.example.test:3307/production_guardian_law",
          DATABASE_HOST: "ignored.example.test",
          DATABASE_NAME: "ignored_database",
        },
        localEnvironment,
      ),
    );

    expect(target).toEqual({
      host: "db.example.test",
      port: "3307",
      database: "production_guardian_law",
    });
    expect(JSON.stringify(target)).not.toContain("production_password");
  });

  it("uses complete cPanel-style process variables instead of a local DATABASE_URL", () => {
    const target = getMigrationDatabaseTarget(
      resolveMigrationEnvironment(
        {
          DATABASE_HOST: "cpanel-db.example.test",
          DATABASE_PORT: "3308",
          DATABASE_NAME: "guardian_production",
          DATABASE_USER: "guardian_user",
          DATABASE_PASSWORD: "pa:ss@word/with?characters",
        },
        localEnvironment,
      ),
    );

    expect(target).toEqual({
      host: "cpanel-db.example.test",
      port: "3308",
      database: "guardian_production",
    });
    expect(JSON.stringify(target)).not.toContain("pa:ss@word/with?characters");
  });

  it("fails rather than combining partial process variables with local values", () => {
    const environment = resolveMigrationEnvironment(
      { DATABASE_HOST: "cpanel-db.example.test" },
      localEnvironment,
    );

    expect(() => getMigrationDatabaseTarget(environment)).toThrow();
  });
});
