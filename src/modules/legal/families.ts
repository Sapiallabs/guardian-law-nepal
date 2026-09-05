import "server-only";
import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { getAffectedRows } from "@/db/write-result";
import { legalFamilies, laws } from "@/db/schema";

export async function listLegalFamilies() { return getDatabase().select().from(legalFamilies).orderBy(asc(legalFamilies.title)); }
export async function listFamilyInstruments(familyId: string) { return getDatabase().select().from(laws).where(eq(laws.legalFamilyId, familyId)).orderBy(asc(laws.instrumentType), asc(laws.title)); }
export async function createLegalFamily(input: { title: string; slug: string; description?: string; userId: string }) {
  const db = getDatabase();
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
  const updated = await db.update(legalFamilies).set({ title: input.title, slug: input.slug, description: input.description || null, updatedBy: input.userId, updatedAt: new Date() }).where(eq(legalFamilies.id, input.id));
  if (getAffectedRows(updated) !== 1) throw new Error("Legal family was not found.");
  const [family] = await db.select().from(legalFamilies).where(eq(legalFamilies.id, input.id)).limit(1);
  if (!family) throw new Error("Legal family was not found.");
  return family;
}
