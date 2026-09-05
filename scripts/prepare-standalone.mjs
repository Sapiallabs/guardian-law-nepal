import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const standaloneRoot = join(process.cwd(), ".next", "standalone");
const staticSource = join(process.cwd(), ".next", "static");
const staticTarget = join(standaloneRoot, ".next", "static");
const publicSource = join(process.cwd(), "public");
const publicTarget = join(standaloneRoot, "public");

if (!existsSync(standaloneRoot)) {
  throw new Error("Next standalone output is missing. Run `next build` first.");
}

if (existsSync(staticSource)) {
  mkdirSync(join(standaloneRoot, ".next"), { recursive: true });
  cpSync(staticSource, staticTarget, { recursive: true, force: true });
}

if (existsSync(publicSource)) {
  cpSync(publicSource, publicTarget, { recursive: true, force: true });
}
