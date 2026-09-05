import { spawn } from "node:child_process";
import { once } from "node:events";
import { config } from "dotenv";

config({ path: ".env.local", override: true });

const endpoint = "http://127.0.0.1:3000";
const server = spawn(process.execPath, [".next/standalone/server.js"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    HOSTNAME: "127.0.0.1",
    PORT: "3000",
  },
  stdio: "inherit",
  windowsHide: true,
});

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

function runPlaywright() {
  const testProcess = spawn(
    process.execPath,
    ["node_modules/@playwright/test/cli.js", "test"],
    {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PLAYWRIGHT_BASE_URL: endpoint,
    },
    stdio: "inherit",
    windowsHide: true,
    },
  );

  return new Promise((resolve, reject) => {
    testProcess.once("error", reject);
    testProcess.once("exit", (code) => resolve(code ?? 1));
  });
}

async function stopServer() {
  if (!server.pid || server.exitCode !== null) {
    return;
  }

  server.kill();
  await Promise.race([once(server, "exit"), delay(5_000)]);
}

try {
  await waitForServer();
  process.exitCode = await runPlaywright();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await stopServer();
}
