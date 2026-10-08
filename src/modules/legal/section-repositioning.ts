export const sectionPlacementKinds = [
  "KEEP",
  "BEGINNING",
  "BEFORE",
  "AFTER",
  "END",
] as const;

export type SectionPlacementKind = (typeof sectionPlacementKinds)[number];

export type SectionPlacement =
  | { kind: "KEEP" | "BEGINNING" | "END" }
  | { kind: "BEFORE" | "AFTER"; targetSectionId: string };

export type RepositionableSection = {
  id: string;
  sortOrder: number;
  createdAt: Date;
};

export type SectionOrderChange = {
  id: string;
  oldSortOrder: number;
  newSortOrder: number;
  oldPosition: number;
  newPosition: number;
};

export type SectionRepositionPlan<T extends RepositionableSection> = {
  orderedSections: T[];
  changes: SectionOrderChange[];
  affectedSections: SectionOrderChange[];
  didChange: boolean;
  movedSection: SectionOrderChange;
  oldPreviousSectionId: string | null;
  oldNextSectionId: string | null;
  newPreviousSectionId: string | null;
  newNextSectionId: string | null;
  targetSection: T | null;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseSectionPosition(value: unknown): SectionPlacement {
  if (typeof value !== "string") {
    throw new Error("A section position is required.");
  }

  const position = value.trim();
  if (
    position === "KEEP" ||
    position === "BEGINNING" ||
    position === "END"
  ) {
    return { kind: position };
  }

  const match = /^(BEFORE|AFTER):(.+)$/.exec(position);
  if (!match || !uuidPattern.test(match[2])) {
    throw new Error("The selected section position is invalid.");
  }

  return {
    kind: match[1] as "BEFORE" | "AFTER",
    targetSectionId: match[2],
  };
}

export function validateSectionPlacement(
  value: unknown,
): asserts value is SectionPlacement {
  if (!value || typeof value !== "object") {
    throw new Error("The selected section position is invalid.");
  }

  const placement = value as {
    kind?: unknown;
    targetSectionId?: unknown;
  };
  if (
    typeof placement.kind !== "string" ||
    !sectionPlacementKinds.includes(placement.kind as SectionPlacementKind)
  ) {
    throw new Error("The selected section position is invalid.");
  }

  const requiresTarget =
    placement.kind === "BEFORE" || placement.kind === "AFTER";
  if (requiresTarget) {
    if (
      typeof placement.targetSectionId !== "string" ||
      !uuidPattern.test(placement.targetSectionId)
    ) {
      throw new Error("The selected section position is invalid.");
    }
  } else if (placement.targetSectionId !== undefined) {
    throw new Error("The selected section position is invalid.");
  }
}

export function orderSections<T extends RepositionableSection>(
  sections: readonly T[],
): T[] {
  return [...sections].sort((left, right) => {
    if (left.sortOrder !== right.sortOrder) {
      return left.sortOrder - right.sortOrder;
    }

    const createdAtDifference =
      left.createdAt.getTime() - right.createdAt.getTime();
    if (createdAtDifference !== 0) return createdAtDifference;

    return left.id.localeCompare(right.id);
  });
}

/**
 * Uses the same deterministic ordering rules as section repositioning after a
 * safe draft section is removed from a chapter.
 */
export function planSectionOrderNormalization<T extends RepositionableSection>(
  sections: readonly T[],
) {
  const orderedSections = orderSections(sections);
  if (!orderedSections.length) return { changes: [], orderedSections };

  const firstSortOrder = Math.min(
    ...orderedSections.map((section) => section.sortOrder),
  );
  const changes = orderedSections
    .map((section, index) => ({
      id: section.id,
      oldSortOrder: section.sortOrder,
      newSortOrder: firstSortOrder + index,
    }))
    .filter((change) => change.oldSortOrder !== change.newSortOrder);

  return { changes, orderedSections };
}

export function planSectionReposition<T extends RepositionableSection>(
  sections: readonly T[],
  sourceSectionId: string,
  placement: SectionPlacement,
): SectionRepositionPlan<T> {
  validateSectionPlacement(placement);
  const currentSections = orderSections(sections);
  const sourceIndex = currentSections.findIndex(
    (section) => section.id === sourceSectionId,
  );
  if (sourceIndex === -1) {
    throw new Error("Section was not found in this chapter.");
  }

  const source = currentSections[sourceIndex];
  const unchangedMove: SectionOrderChange = {
    id: source.id,
    oldSortOrder: source.sortOrder,
    newSortOrder: source.sortOrder,
    oldPosition: sourceIndex + 1,
    newPosition: sourceIndex + 1,
  };
  if (placement.kind === "KEEP") {
    return {
      orderedSections: currentSections,
      changes: [],
      affectedSections: [],
      didChange: false,
      movedSection: unchangedMove,
      oldPreviousSectionId: currentSections[sourceIndex - 1]?.id ?? null,
      oldNextSectionId: currentSections[sourceIndex + 1]?.id ?? null,
      newPreviousSectionId: currentSections[sourceIndex - 1]?.id ?? null,
      newNextSectionId: currentSections[sourceIndex + 1]?.id ?? null,
      targetSection: null,
    };
  }

  let targetSection: T | null = null;
  if (placement.kind === "BEFORE" || placement.kind === "AFTER") {
    targetSection = currentSections.find(
      (section) => section.id === placement.targetSectionId,
    ) ?? null;
    if (!targetSection) {
      throw new Error("Target section was not found in this chapter.");
    }
    if (targetSection.id === source.id) {
      throw new Error("A section cannot be positioned relative to itself.");
    }
  }

  const withoutSource = currentSections.filter(
    (section) => section.id !== source.id,
  );
  let destinationIndex: number;
  switch (placement.kind) {
    case "BEGINNING":
      destinationIndex = 0;
      break;
    case "END":
      destinationIndex = withoutSource.length;
      break;
    case "BEFORE": {
      destinationIndex = withoutSource.findIndex(
        (section) => section.id === placement.targetSectionId,
      );
      break;
    }
    case "AFTER": {
      const targetIndex = withoutSource.findIndex(
        (section) => section.id === placement.targetSectionId,
      );
      destinationIndex = targetIndex + 1;
      break;
    }
  }

  if (destinationIndex < 0 || destinationIndex > withoutSource.length) {
    throw new Error("Target section was not found in this chapter.");
  }

  const orderedSections = [
    ...withoutSource.slice(0, destinationIndex),
    source,
    ...withoutSource.slice(destinationIndex),
  ];
  const firstSortOrder = Math.min(
    ...currentSections.map((section) => section.sortOrder),
  );
  const oldPositions = new Map(
    currentSections.map((section, index) => [section.id, index + 1]),
  );
  const changes = orderedSections.map((section, index) => ({
    id: section.id,
    oldSortOrder: section.sortOrder,
    newSortOrder: firstSortOrder + index,
    oldPosition: oldPositions.get(section.id) ?? index + 1,
    newPosition: index + 1,
  }));
  const movedSection = changes.find((change) => change.id === source.id);
  if (!movedSection) throw new Error("Section repositioning could not be planned.");

  const didChange =
    orderedSections.some(
      (section, index) => section.id !== currentSections[index]?.id,
    ) || changes.some((change) => change.oldSortOrder !== change.newSortOrder);
  const affectedSections = changes.filter(
    (change) =>
      change.id === source.id || change.oldSortOrder !== change.newSortOrder,
  );
  const newSourceIndex = orderedSections.findIndex(
    (section) => section.id === source.id,
  );

  return {
    orderedSections,
    changes,
    affectedSections,
    didChange,
    movedSection,
    oldPreviousSectionId: currentSections[sourceIndex - 1]?.id ?? null,
    oldNextSectionId: currentSections[sourceIndex + 1]?.id ?? null,
    newPreviousSectionId: orderedSections[newSourceIndex - 1]?.id ?? null,
    newNextSectionId: orderedSections[newSourceIndex + 1]?.id ?? null,
    targetSection,
  };
}
