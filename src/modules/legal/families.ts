import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, ne } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { getAffectedRows } from "@/db/write-result";
import { legalFamilies, laws } from "@/db/schema";
import { assertSlugIsAvailable } from "./slugs";

export async function listLegalFamilies() { return getDatabase().select().from(legalFamilies).orderBy(asc(legalFamilies.title), asc(legalFamilies.createdAt), asc(legalFamilies.id)); }
export async function listFamilyInstruments(familyId: string) { return getDatabase().select().from(laws).where(eq(laws.legalFamilyId, familyId)).orderBy(asc(laws.instrumentType), asc(laws.title), asc(laws.createdAt), asc(laws.id)); }
export async function createLegalFamily(input: { title: string; slug: string; description?: string; userId: string }) {
  const db = getDatabase();
  await ensureLegalFamilySlugIsAvailable(input.slug);
  const familyId = randomUUID();
  await db.insert(legalFamilies).values({ id: familyId, title: input.title, slug: input.slug, description: input.description || null, createdBy: input.userId, updatedBy: input.userId });
  const [family] = await db.select().from(legalFamilies).where(eq(legalFamilies.id, familyId)).limit(1);
  if (!family) throw new Error("Legal family could not be created.");
  return family;
}
export async function updateLegalFamily(input: { id: string; title: string; slug: string; description?: string; userId: string }) {
  const db = getDatabase();
  const [existing] = await db.select({ id: legalFamilies.id }).from(legalFamilies).where(eq(legalFamilies.id, input.id)).limit(1);
  if (!existing) throw new Error("Legal family was not found.");
  await ensureLegalFamilySlugIsAvailable(input.slug, input.id);
  const updated = await db.update(legalFamilies).set({ title: input.title, slug: input.slug, description: input.description || null, updatedBy: input.userId, updatedAt: new Date() }).where(eq(legalFamilies.id, input.id));
  if (getAffectedRows(updated) !== 1) throw new Error("Legal family was not found.");
  const [family] = await db.select().from(legalFamilies).where(eq(legalFamilies.id, input.id)).limit(1);
  if (!family) throw new Error("Legal family was not found.");
  return family;
}

export async function isLegalFamilySlugAvailable(slug: string, excludingId?: string) {
  const conditions = excludingId
    ? and(eq(legalFamilies.slug, slug), ne(legalFamilies.id, excludingId))
    : eq(legalFamilies.slug, slug);
  const [existing] = await getDatabase()
    .select({ id: legalFamilies.id })
    .from(legalFamilies)
    .where(conditions)
    .limit(1);
  return !existing;
}

export async function ensureLegalFamilySlugIsAvailable(
  slug: string,
  excludingId?: string,
) {
  assertSlugIsAvailable(
    await isLegalFamilySlugAvailable(slug, excludingId),
    "legal family",
  );
}
