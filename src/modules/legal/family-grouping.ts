/**
 * The stable identity and visible label for instruments that do not belong to
 * a supplied legal family. Legal-family IDs are UUIDs, so the group ID cannot
 * collide with a persisted family record.
 */
export const STANDALONE_INSTRUMENTS_GROUP_ID = "standalone-instruments";
export const STANDALONE_INSTRUMENTS_GROUP_TITLE = "Standalone Instruments";

/** The minimum family data needed to form an ordered group. */
export type LegalFamilyGroupFamily = {
  id: string;
  title: string;
};

/** The minimum instrument data needed to assign it to a legal-family group. */
export type LegalFamilyGroupInstrument = {
  legalFamilyId: string | null;
};

export type LegalFamilyInstrumentGroup<
  TFamily extends LegalFamilyGroupFamily = LegalFamilyGroupFamily,
  TInstrument extends LegalFamilyGroupInstrument = LegalFamilyGroupInstrument,
> = {
  /** A stable UI key: the persisted family ID or the standalone constant. */
  id: string;
  /** Null only for the synthetic standalone group. */
  family: TFamily | null;
  /** The persisted family ID, or null for the synthetic standalone group. */
  familyId: string | null;
  instruments: TInstrument[];
  isStandalone: boolean;
  title: string;
};

export type GroupLegalFamilyInstrumentsOptions = {
  /**
   * Include supplied legal families even when no input instrument belongs to
   * them. The synthetic standalone group is included only when it has items.
   */
  includeEmptyFamilies?: boolean;
};

/**
 * Groups already ordered records without sorting or mutating either input.
 * Instruments with a null, empty, or unknown family ID remain visible in one
 * final standalone group rather than being silently dropped.
 */
export function groupLegalFamilyInstruments<
  TFamily extends LegalFamilyGroupFamily,
  TInstrument extends LegalFamilyGroupInstrument,
>(
  families: readonly TFamily[],
  instruments: readonly TInstrument[],
  options: GroupLegalFamilyInstrumentsOptions = {},
): LegalFamilyInstrumentGroup<TFamily, TInstrument>[] {
  const instrumentsByFamilyId = new Map<string, TInstrument[]>();
  const familyIds = new Set(families.map((family) => family.id));
  const standaloneInstruments: TInstrument[] = [];

  for (const instrument of instruments) {
    const familyId = instrument.legalFamilyId;
    if (familyId && familyIds.has(familyId)) {
      const groupInstruments = instrumentsByFamilyId.get(familyId);
      if (groupInstruments) {
        groupInstruments.push(instrument);
      } else {
        instrumentsByFamilyId.set(familyId, [instrument]);
      }
    } else {
      standaloneInstruments.push(instrument);
    }
  }

  const groups: LegalFamilyInstrumentGroup<TFamily, TInstrument>[] = [];
  for (const family of families) {
    const familyInstruments = instrumentsByFamilyId.get(family.id) ?? [];
    if (!options.includeEmptyFamilies && !familyInstruments.length) {
      continue;
    }
    groups.push({
      id: family.id,
      family,
      familyId: family.id,
      instruments: familyInstruments,
      isStandalone: false,
      title: family.title,
    });
  }

  if (standaloneInstruments.length) {
    groups.push({
      id: STANDALONE_INSTRUMENTS_GROUP_ID,
      family: null,
      familyId: null,
      instruments: standaloneInstruments,
      isStandalone: true,
      title: STANDALONE_INSTRUMENTS_GROUP_TITLE,
    });
  }

  return groups;
}
