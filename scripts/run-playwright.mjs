import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { config } from "dotenv";

config({ path: ".env.local", override: false });

const endpoint = "http://127.0.0.1:3000";
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const npmCliPath = process.env.npm_execpath;
const testEnvironment = {
  ...process.env,
  APP_URL: endpoint,
  AUTH_SECRET: randomBytes(48).toString("base64url"),
  E2E_TEST_MODE: "1",
  E2E_TEST_PASSWORD: randomBytes(48).toString("base64url"),
};
let server;

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForServer() {
  const timeoutAt = Date.now() + 120_000;

  while (Date.now() < timeoutAt) {
    try {
      const response = await fetch(endpoint);
      if (response.ok) {
        return;
      }
    } catch {
      // The server is still starting.
    }

    await delay(250);
  }

  throw new Error("Timed out waiting for the Playwright test server.");
}

function runCommand(command, args, environment = testEnvironment) {
  const child = spawn(command, args, {
    cwd: process.cwd(),
    env: environment,
    stdio: "inherit",
    windowsHide: true,
  });

  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => resolve(code ?? 1));
  });
}

function runNpm(args, environment = testEnvironment) {
  return npmCliPath
    ? runCommand(process.execPath, [npmCliPath, ...args], environment)
    : runCommand(npmCommand, args, environment);
}

async function stopServer() {
  if (!server?.pid || server.exitCode !== null) {
    return;
  }

  server.kill();
  await Promise.race([once(server, "exit"), delay(5_000)]);
}

try {
  if (process.env.E2E_SKIP_BUILD !== "1") {
    if (await runNpm(["run", "build"]) !== 0) {
      throw new Error("The production build failed before browser tests could start.");
    }
  } else {
    console.log("Reusing the existing standalone production build for browser tests.");
  }
  if (await runNpm(["run", "test:e2e:fixture", "--", "seed"]) !== 0) {
    throw new Error("The authenticated E2E fixture could not be seeded.");
  }
  server = spawn(process.execPath, [".next/standalone/server.js"], {
    cwd: process.cwd(),
    env: {
      ...testEnvironment,
      HOSTNAME: "127.0.0.1",
      PORT: "3000",
    },
    stdio: "inherit",
    windowsHide: true,
  });
  await waitForServer();
  process.exitCode = await runCommand(
    process.execPath,
    ["node_modules/@playwright/test/cli.js", "test"],
    { ...testEnvironment, PLAYWRIGHT_BASE_URL: endpoint },
  );
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await stopServer();
  const cleanupExitCode = await runNpm(["run", "test:e2e:fixture", "--", "cleanup"]);
  if (cleanupExitCode !== 0) process.exitCode = 1;
}
