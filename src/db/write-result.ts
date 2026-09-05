/**
 * Extract the affected-row count from a Drizzle write result backed by mysql2.
 * mysql2 may expose the result directly or as the first item in a tuple.
 */
export function getAffectedRows(result: unknown): number {
  if (Array.isArray(result)) {
    return getAffectedRows(result[0]);
  }

  if (result && typeof result === "object") {
    const writeResult = result as { affectedRows?: unknown; rowCount?: unknown; count?: unknown };
    if (typeof writeResult.affectedRows === "number") {
      return writeResult.affectedRows;
    }
    if (typeof writeResult.rowCount === "number") {
      return writeResult.rowCount;
    }
    if (typeof writeResult.count === "number") {
      return writeResult.count;
    }
  }

  throw new Error("Database write did not return an affected-row count.");
}
