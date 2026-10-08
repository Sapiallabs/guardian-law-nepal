import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { getAffectedRows } from "@/db/write-result";
import { amendmentActions, amendments, chapters, laws, sectionLinks, sectionRevisions, sections } from "@/db/schema";
import { emptyDocument, extractPlainText } from "./rich-text";
import { type AmendmentActionType } from "./amendment-actions";
import { dedupeSectionLinkTargets } from "./section-links";

export { actionTypes } from "./amendment-actions";
const legalDateOrder = [asc(amendments.effectiveDate), asc(amendments.gazettePublicationDate), asc(amendments.publicationDate), asc(amendments.title), asc(amendments.id)];
const textDocument = (text?: string) => text?.trim() ? { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: text.trim() }] }] } : emptyDocument;

export async function listAmendments(lawId: string) { return getDatabase().select().from(amendments).where(eq(amendments.lawId, lawId)).orderBy(...legalDateOrder); }
export async function listPublishedAmendments(lawId: string) { const rows = await getDatabase().select().from(amendments).where(and(eq(amendments.lawId, lawId), eq(amendments.status, "PUBLISHED"))).orderBy(...legalDateOrder); return rows.map((amendment, index) => ({ ...amendment, serial: index + 1, particulars: amendment.particulars || amendment.description || "Particulars not yet recorded." })); }
export async function getAmendment(lawId: string, amendmentId: string) { const [amendment] = await getDatabase().select().from(amendments).where(and(eq(amendments.lawId, lawId), eq(amendments.id, amendmentId))).limit(1); return amendment || null; }
export async function listAmendmentActions(amendmentId: string) { return getDatabase().select().from(amendmentActions).where(eq(amendmentActions.amendmentId, amendmentId)).orderBy(asc(amendmentActions.sortOrder), asc(amendmentActions.createdAt)); }

export async function createAmendment(input: { lawId: string; title: string; shortDisplayTitle?: string; amendmentYear?: string; reference?: string; particulars: string; gazettePublicationDate?: Date; effectiveDate?: Date; userId: string }) {
  const db = getDatabase();
  const amendmentId = randomUUID();
  await db.insert(amendments).values({ id: amendmentId, lawId: input.lawId, title: input.title, shortDisplayTitle: input.shortDisplayTitle || null, amendmentYear: input.amendmentYear || null, reference: input.reference || null, particulars: input.particulars, description: input.particulars, gazettePublicationDate: input.gazettePublicationDate || null, effectiveDate: input.effectiveDate || null, createdBy: input.userId, updatedBy: input.userId });
  const [amendment] = await db.select().from(amendments).where(eq(amendments.id, amendmentId)).limit(1);
  if (!amendment) throw new Error("Amendment could not be created.");
  return amendment;
}
export async function updateAmendment(input: { id: string; lawId: string; title: string; shortDisplayTitle?: string; amendmentYear?: string; reference?: string; particulars: string; gazettePublicationDate?: Date; effectiveDate?: Date; userId: string }) {
  const db = getDatabase();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from amendments where id = ${input.id} for update`);
    const [draft] = await tx.select({ id: amendments.id }).from(amendments).where(and(eq(amendments.id, input.id), eq(amendments.lawId, input.lawId), eq(amendments.status, "DRAFT"))).limit(1);
    if (!draft) throw new Error("Only a draft amendment can be edited.");
    const updated = await tx.update(amendments).set({ title: input.title, shortDisplayTitle: input.shortDisplayTitle || null, amendmentYear: input.amendmentYear || null, reference: input.reference || null, particulars: input.particulars, description: input.particulars, gazettePublicationDate: input.gazettePublicationDate || null, effectiveDate: input.effectiveDate || null, updatedBy: input.userId, updatedAt: new Date() }).where(and(eq(amendments.id, input.id), eq(amendments.lawId, input.lawId), eq(amendments.status, "DRAFT")));
    if (getAffectedRows(updated) !== 1) throw new Error("Only a draft amendment can be edited.");
    const [row] = await tx.select().from(amendments).where(eq(amendments.id, input.id)).limit(1);
    if (!row) throw new Error("Only a draft amendment can be edited.");
    return row;
  });
}

export async function addAmendmentAction(input: { amendmentId: string; lawId: string; actionType: AmendmentActionType; sectionId?: string; chapterId?: string; insertAfterSectionId?: string; newSectionNumber?: string; newSectionTitle?: string; description?: string; legalText?: string; citationPlacement?: string; sortOrder: number; userId: string }) {
  const db = getDatabase(); const [amendment] = await db.select().from(amendments).where(and(eq(amendments.id, input.amendmentId), eq(amendments.lawId, input.lawId), eq(amendments.status, "DRAFT"))).limit(1); if (!amendment) throw new Error("Amendment was not found or is already published.");
  if (input.actionType === "ADD") { if (!input.chapterId || !input.newSectionNumber || !input.newSectionTitle || !input.legalText?.trim()) throw new Error("ADD requires a chapter, section number, title, and legal text."); } else if (!input.sectionId) throw new Error("This action requires an existing section.");
  if (input.sectionId) { const [section] = await db.select().from(sections).where(and(eq(sections.id, input.sectionId), eq(sections.lawId, input.lawId))).limit(1); if (!section) throw new Error("Section was not found in this Act."); }
  if (input.chapterId) { const [chapter] = await db.select({ id: chapters.id }).from(chapters).where(and(eq(chapters.id, input.chapterId), eq(chapters.lawId, input.lawId))).limit(1); if (!chapter) throw new Error("Chapter was not found in this Act."); }
  const plannedContentJson = input.actionType === "MODIFY" || input.actionType === "REPLACE" || input.actionType === "ADD" ? textDocument(input.legalText) : null;
  const actionId = randomUUID();
  await db.insert(amendmentActions).values({ id: actionId, amendmentId: input.amendmentId, actionType: input.actionType, sectionId: input.sectionId || null, chapterId: input.chapterId || null, insertAfterSectionId: input.insertAfterSectionId || null, newSectionNumber: input.newSectionNumber || null, newSectionTitle: input.newSectionTitle || null, description: input.description || null, plannedContentJson, plannedContentText: plannedContentJson ? extractPlainText(plannedContentJson) : null, citationPlacement: input.citationPlacement || "SECTION", sortOrder: input.sortOrder, createdBy: input.userId });
  const [action] = await db.select().from(amendmentActions).where(eq(amendmentActions.id, actionId)).limit(1);
  if (!action) throw new Error("Amendment action could not be created.");
  return action;
}
export async function removeAmendmentAction(input: { amendmentId: string; actionId: string; lawId: string }) {
  const db = getDatabase();
  await db.transaction(async (tx) => {
    await tx.execute(sql`select id from amendments where id = ${input.amendmentId} for update`);
    const [action] = await tx.select({ id: amendmentActions.id }).from(amendmentActions).innerJoin(amendments, eq(amendmentActions.amendmentId, amendments.id)).where(and(eq(amendmentActions.id, input.actionId), eq(amendmentActions.amendmentId, input.amendmentId), eq(amendments.lawId, input.lawId), eq(amendments.status, "DRAFT"))).limit(1);
    if (!action) throw new Error("Only draft amendment actions can be removed.");
    const deleted = await tx.delete(amendmentActions).where(and(eq(amendmentActions.id, input.actionId), eq(amendmentActions.amendmentId, input.amendmentId)));
    if (getAffectedRows(deleted) !== 1) throw new Error("Only draft amendment actions can be removed.");
  });
}

export async function publishAmendment(input: { lawId: string; amendmentId: string; userId: string }) {
  const db = getDatabase(); return db.transaction(async (tx) => {
    await tx.execute(sql`select id from amendments where id = ${input.amendmentId} for update`);
    const [amendment] = await tx.select().from(amendments).where(and(eq(amendments.id, input.amendmentId), eq(amendments.lawId, input.lawId), eq(amendments.status, "DRAFT"))).limit(1); if (!amendment) throw new Error("Draft amendment was not found.");
    const actions = await tx.select().from(amendmentActions).where(eq(amendmentActions.amendmentId, amendment.id)).orderBy(asc(amendmentActions.sortOrder), asc(amendmentActions.createdAt)); if (!actions.length) throw new Error("Add at least one affected provision before publishing.");
    const now = new Date(); const existing = new Map<string, typeof actions>(); for (const action of actions) if (action.sectionId) existing.set(action.sectionId, [...(existing.get(action.sectionId) || []), action]);
    for (const [sectionId, sectionActions] of existing) {
      await tx.execute(sql`select id from sections where id = ${sectionId} for update`); const [section] = await tx.select().from(sections).where(and(eq(sections.id, sectionId), eq(sections.lawId, input.lawId))).limit(1); if (!section?.currentPublishedRevisionId) throw new Error("Every affected existing section must have a current published revision.");
      const [current] = await tx.select().from(sectionRevisions).where(and(eq(sectionRevisions.id, section.currentPublishedRevisionId), eq(sectionRevisions.status, "PUBLISHED"))).limit(1); if (!current) throw new Error("An affected section has an invalid current revision.");
      const textAction = [...sectionActions].reverse().find((action) => (action.actionType === "MODIFY" || action.actionType === "REPLACE") && action.plannedContentJson); const repealed = sectionActions.some((action) => action.actionType === "REPEAL"); const renumber = [...sectionActions].reverse().find((action) => action.actionType === "RENUMBER" && action.newSectionNumber); const needsRevision = Boolean(textAction || repealed); let revisionId: string | null = null;
      if (needsRevision) {
        const [max] = await tx.select({ value: sql<number>`coalesce(max(${sectionRevisions.revisionNumber}), 0)` }).from(sectionRevisions).where(eq(sectionRevisions.sectionId, section.id));
        const contentJson = textAction?.plannedContentJson || current.contentJson;
        const contentText = textAction?.plannedContentText || current.contentText;
        const newRevisionId = randomUUID();
        await tx.insert(sectionRevisions).values({ id: newRevisionId, sectionId: section.id, revisionNumber: max.value + 1, status: "PUBLISHED", contentJson, contentText, changeNote: amendment.title, revisionReason: "LEGAL_CHANGE", amendmentId: amendment.id, createdBy: input.userId, updatedBy: input.userId, publishedBy: input.userId, publishedAt: now, effectiveDate: amendment.effectiveDate || null });
        revisionId = newRevisionId;
        const updatedSection = await tx.update(sections).set({ currentPublishedRevisionId: newRevisionId, status: repealed ? "REPEALED" : section.status, sectionNumber: renumber?.newSectionNumber || section.sectionNumber, updatedBy: input.userId, updatedAt: now }).where(eq(sections.id, section.id));
        if (getAffectedRows(updatedSection) !== 1) throw new Error("Affected section could not be updated.");
      } else if (renumber) {
        const updatedSection = await tx.update(sections).set({ sectionNumber: renumber.newSectionNumber!, updatedBy: input.userId, updatedAt: now }).where(eq(sections.id, section.id));
        if (getAffectedRows(updatedSection) !== 1) throw new Error("Affected section could not be updated.");
      }
      for (const action of sectionActions) {
        const linkedAction = await tx.update(amendmentActions).set({ resultingRevisionId: revisionId, previousSectionNumber: section.sectionNumber }).where(eq(amendmentActions.id, action.id));
        if (getAffectedRows(linkedAction) !== 1) throw new Error("Amendment action could not be linked to its result.");
      }
    }
    for (const action of actions.filter((item) => item.actionType === "ADD")) {
      if (!action.chapterId || !action.newSectionNumber || !action.newSectionTitle || !action.plannedContentJson || !action.plannedContentText) throw new Error("Inserted sections require complete details.");
      const [chapter] = await tx.select({ id: chapters.id }).from(chapters).where(and(eq(chapters.id, action.chapterId), eq(chapters.lawId, input.lawId))).limit(1);
      if (!chapter) throw new Error("Inserted section chapter was not found.");
      let sortOrder = action.sortOrder;
      if (action.insertAfterSectionId) { const [anchor] = await tx.select().from(sections).where(and(eq(sections.id, action.insertAfterSectionId), eq(sections.chapterId, action.chapterId))).limit(1); if (!anchor) throw new Error("Insert-after section was not found in the selected chapter."); sortOrder = anchor.sortOrder + 1; await tx.execute(sql`update sections set sort_order = sort_order + 1 where chapter_id = ${action.chapterId} and sort_order >= ${sortOrder}`); }
      const sectionId = randomUUID();
      const revisionId = randomUUID();
      await tx.insert(sections).values({ id: sectionId, lawId: input.lawId, chapterId: action.chapterId, sectionNumber: action.newSectionNumber, title: action.newSectionTitle, sortOrder, status: "PUBLISHED", createdBy: input.userId, updatedBy: input.userId });
      await tx.insert(sectionRevisions).values({ id: revisionId, sectionId, revisionNumber: 1, status: "PUBLISHED", contentJson: action.plannedContentJson, contentText: action.plannedContentText, changeNote: amendment.title, revisionReason: "LEGAL_CHANGE", amendmentId: amendment.id, createdBy: input.userId, updatedBy: input.userId, publishedBy: input.userId, publishedAt: now, effectiveDate: amendment.effectiveDate || null });
      const updatedSection = await tx.update(sections).set({ currentPublishedRevisionId: revisionId, updatedAt: now }).where(eq(sections.id, sectionId));
      if (getAffectedRows(updatedSection) !== 1) throw new Error("Inserted section could not be published.");
      const updatedAction = await tx.update(amendmentActions).set({ sectionId, resultingRevisionId: revisionId }).where(eq(amendmentActions.id, action.id));
      if (getAffectedRows(updatedAction) !== 1) throw new Error("Inserted section amendment action could not be updated.");
    }
    const published = await tx.update(amendments).set({ status: "PUBLISHED", publishedBy: input.userId, publishedAt: now, updatedBy: input.userId, updatedAt: now }).where(and(eq(amendments.id, amendment.id), eq(amendments.status, "DRAFT")));
    if (getAffectedRows(published) !== 1) throw new Error("Draft amendment was not found.");
    await tx.update(laws).set({ status: "PUBLISHED", updatedBy: input.userId, updatedAt: now }).where(eq(laws.id, input.lawId));
    return amendment.id;
  });
}

export async function getSectionAmendmentReferences(lawId: string, sectionId: string, revisionId: string) { const catalogue = await listPublishedAmendments(lawId); const serialById = new Map(catalogue.map((amendment) => [amendment.id, amendment.serial])); const rows = await getDatabase().select({ action: amendmentActions, amendment: amendments }).from(amendmentActions).innerJoin(amendments, eq(amendmentActions.amendmentId, amendments.id)).where(and(eq(amendmentActions.sectionId, sectionId), eq(amendmentActions.resultingRevisionId, revisionId), eq(amendments.status, "PUBLISHED"))); return rows.map(({ action, amendment }) => ({ amendment, action, serial: serialById.get(amendment.id)! })); }

const linkTouchesSection = (sectionId: string) =>
  or(
    eq(sectionLinks.sourceSectionId, sectionId),
    eq(sectionLinks.targetSectionId, sectionId),
  );

const linkedSectionJoin = (sectionId: string) =>
  or(
    and(
      eq(sectionLinks.sourceSectionId, sectionId),
      eq(sections.id, sectionLinks.targetSectionId),
    ),
    and(
      eq(sectionLinks.targetSectionId, sectionId),
      eq(sections.id, sectionLinks.sourceSectionId),
    ),
  );

export async function listSectionLinks(sectionId: string) {
  const rows = await getDatabase()
    .select({ link: sectionLinks, target: sections, targetLaw: laws })
    .from(sectionLinks)
    .innerJoin(sections, linkedSectionJoin(sectionId))
    .innerJoin(laws, eq(sections.lawId, laws.id))
    .where(linkTouchesSection(sectionId))
    .orderBy(asc(sectionLinks.displayOrder), asc(sectionLinks.createdAt));
  return dedupeSectionLinkTargets(rows);
}

export async function listPublishedSectionLinks(sectionId: string) {
  const rows = await getDatabase()
    .select({ link: sectionLinks, target: sections, targetLaw: laws })
    .from(sectionLinks)
    .innerJoin(sections, linkedSectionJoin(sectionId))
    .innerJoin(laws, eq(sections.lawId, laws.id))
    .innerJoin(
      sectionRevisions,
      and(
        eq(sectionRevisions.id, sections.currentPublishedRevisionId),
        eq(sectionRevisions.status, "PUBLISHED"),
      ),
    )
    .where(linkTouchesSection(sectionId))
    .orderBy(asc(sectionLinks.displayOrder), asc(sectionLinks.createdAt));
  return dedupeSectionLinkTargets(rows);
}

export async function listLinkableSections(sourceSectionId: string) { return getDatabase().select({ section: sections, law: laws }).from(sections).innerJoin(laws, eq(sections.lawId, laws.id)).where(sql`${sections.id} <> ${sourceSectionId}`).orderBy(asc(laws.title), asc(sections.sortOrder), asc(sections.createdAt)); }
export async function createSectionLink(input: { sourceSectionId: string; targetSectionId: string; linkText: string; editorDescription?: string; displayOrder?: number; userId: string }) {
  if (input.sourceSectionId === input.targetSectionId) throw new Error("A section cannot link to itself.");
  const db = getDatabase();
  const [sourceSectionId, targetSectionId] = input.sourceSectionId < input.targetSectionId
    ? [input.sourceSectionId, input.targetSectionId]
    : [input.targetSectionId, input.sourceSectionId];

  return db.transaction(async (tx) => {
    // Every create locks the same two stable identities in the same order. This
    // makes the undirected duplicate check safe when two editors submit opposite
    // directions at the same time, while the directional index remains useful.
    await tx.execute(sql`select id from sections where id in (${sourceSectionId}, ${targetSectionId}) order by id for update`);
    const [duplicate] = await tx
      .select({ id: sectionLinks.id })
      .from(sectionLinks)
      .where(
        or(
          and(
            eq(sectionLinks.sourceSectionId, input.sourceSectionId),
            eq(sectionLinks.targetSectionId, input.targetSectionId),
          ),
          and(
            eq(sectionLinks.sourceSectionId, input.targetSectionId),
            eq(sectionLinks.targetSectionId, input.sourceSectionId),
          ),
        ),
      )
      .limit(1);
    if (duplicate) throw new Error("These provisions are already linked.");

    const id = randomUUID();
    await tx.insert(sectionLinks).values({
      id,
      sourceSectionId,
      targetSectionId,
      relationshipType: "SEE_ALSO",
      linkText: input.linkText.trim(),
      editorDescription: input.editorDescription?.trim() || null,
      displayOrder: input.displayOrder ?? 0,
      createdBy: input.userId,
    });
    const [link] = await tx
      .select()
      .from(sectionLinks)
      .where(eq(sectionLinks.id, id))
      .limit(1);
    if (!link) throw new Error("Section link could not be created.");
    return link;
  });
}
export async function updateSectionLink(input: { id: string; sourceSectionId: string; linkText: string; editorDescription?: string }) {
  const db = getDatabase();
  const ownership = and(eq(sectionLinks.id, input.id), linkTouchesSection(input.sourceSectionId));
  const [existing] = await db.select({ id: sectionLinks.id, sourceSectionId: sectionLinks.sourceSectionId, targetSectionId: sectionLinks.targetSectionId }).from(sectionLinks).where(ownership).limit(1);
  if (!existing) throw new Error("Section link was not found.");
  const reciprocalPair = or(
    and(eq(sectionLinks.sourceSectionId, existing.sourceSectionId), eq(sectionLinks.targetSectionId, existing.targetSectionId)),
    and(eq(sectionLinks.sourceSectionId, existing.targetSectionId), eq(sectionLinks.targetSectionId, existing.sourceSectionId)),
  );
  const updated = await db.update(sectionLinks).set({ linkText: input.linkText.trim(), editorDescription: input.editorDescription?.trim() || null, updatedAt: new Date() }).where(reciprocalPair);
  if (getAffectedRows(updated) < 1) throw new Error("Section link was not found.");
  const [link] = await db.select().from(sectionLinks).where(eq(sectionLinks.id, input.id)).limit(1);
  if (!link) throw new Error("Section link was not found.");
  return link;
}
export async function removeSectionLink(id: string, sourceSectionId: string) {
  const db = getDatabase();
  const ownership = and(eq(sectionLinks.id, id), linkTouchesSection(sourceSectionId));
  const [existing] = await db.select({ id: sectionLinks.id, sourceSectionId: sectionLinks.sourceSectionId, targetSectionId: sectionLinks.targetSectionId }).from(sectionLinks).where(ownership).limit(1);
  if (!existing) throw new Error("Section link was not found.");
  const deleted = await db.delete(sectionLinks).where(or(and(eq(sectionLinks.sourceSectionId, existing.sourceSectionId), eq(sectionLinks.targetSectionId, existing.targetSectionId)), and(eq(sectionLinks.sourceSectionId, existing.targetSectionId), eq(sectionLinks.targetSectionId, existing.sourceSectionId))));
  if (getAffectedRows(deleted) < 1) throw new Error("Section link was not found.");
}
