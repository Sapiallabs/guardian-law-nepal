import { describe, expect, it } from "vitest";
import { MINIMUM_AUTH_SECRET_LENGTH, parseEnvironment } from "@/lib/env";

const testAuthSecret = "GuardianLawNepalBrowserTestSecret!2026-HighEntropy";

describe("parseEnvironment", () => {
  it("accepts a MySQL database URL and application URL", () => {
    const environment = parseEnvironment({
      DATABASE_URL: "mysql://guardian:password@localhost:3306/guardian_law",
      APP_URL: "http://localhost:3000",
      AUTH_SECRET: testAuthSecret,
    });

    expect(environment.DATABASE_URL).toBe(
      "mysql://guardian:password@localhost:3306/guardian_law",
    );
    expect(environment.APP_URL).toBe("http://localhost:3000");
    expect(environment.DATABASE_POOL_LIMIT).toBe(5);
  });

  it("builds a MySQL database URL from cPanel-friendly separate values", () => {
    const environment = parseEnvironment({
      DATABASE_HOST: "mysql.example.test",
      DATABASE_PORT: "3307",
      DATABASE_NAME: "guardian_law",
      DATABASE_USER: "guardian",
      DATABASE_PASSWORD: "password",
      DATABASE_POOL_LIMIT: "7",
    });

    expect(environment.DATABASE_URL).toBe(
      "mysql://guardian:password@mysql.example.test:3307/guardian_law",
    );
    expect(environment.DATABASE_POOL_LIMIT).toBe(7);
  });

  it("rejects non-MySQL URLs and incomplete separate values", () => {
    expect(() =>
      parseEnvironment({
        DATABASE_URL: "https://example.com/not-a-database",
      }),
    ).toThrow();

    expect(() =>
      parseEnvironment({
        DATABASE_HOST: "localhost",
        DATABASE_NAME: "guardian_law",
      }),
    ).toThrow();

    expect(() =>
      parseEnvironment({
        DATABASE_URL: "mysql://guardian:password@localhost:3306/guardian_law",
        DATABASE_POOL_LIMIT: "21",
      }),
    ).toThrow();
  });

  it("rejects short or low-entropy authentication secrets", () => {
    expect(() =>
      parseEnvironment({
        DATABASE_URL: "mysql://guardian:password@localhost:3306/guardian_law",
        AUTH_SECRET: "a".repeat(MINIMUM_AUTH_SECRET_LENGTH),
      }),
    ).toThrow();

    expect(() =>
      parseEnvironment({
        DATABASE_URL: "mysql://guardian:password@localhost:3306/guardian_law",
        AUTH_SECRET: "short-secret",
      }),
    ).toThrow();
  });
});
