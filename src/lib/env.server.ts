import "server-only";
import { parseEnvironment, type ServerEnvironment } from "./env";

let serverEnvironment: ServerEnvironment | undefined;

export function getServerEnvironment(): ServerEnvironment {
  serverEnvironment ??= parseEnvironment(process.env);
  return serverEnvironment;
}
