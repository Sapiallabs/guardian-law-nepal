export function dedupeSectionLinkTargets<
  T extends { target: { id: string } },
>(rows: T[]) {
  const unique = new Map<string, T>();
  for (const row of rows) {
    if (!unique.has(row.target.id)) unique.set(row.target.id, row);
  }
  return [...unique.values()];
}
