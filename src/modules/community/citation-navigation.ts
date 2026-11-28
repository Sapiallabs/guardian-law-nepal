import { sectionReaderHref } from "@/modules/legal/reader-navigation";

export type CommunityCitationNavigationInput = {
  kind: string;
  referenceDocumentId: string | null;
  sectionId: string | null;
  sectionRevisionId: string | null;
};

export type PublishedCitationSectionTarget = {
  id: string;
  lawSlug: string;
  status: string;
};

export function resolveCommunityCitationNavigation(
  citation: CommunityCitationNavigationInput,
  section: PublishedCitationSectionTarget | undefined,
  documentIsPublished: boolean,
) {
  if (citation.kind === "DOCUMENT") {
    return {
      href: citation.referenceDocumentId && documentIsPublished ? "/community/references" : null,
      isHistorical: false,
    };
  }
  if (citation.kind !== "SECTION" || !citation.sectionId || !section) {
    return { href: null, isHistorical: false };
  }
  const currentHref = sectionReaderHref(section.lawSlug, citation.sectionId);
  const isHistorical = section.status === "REPEALED" && Boolean(citation.sectionRevisionId);
  return {
    href: isHistorical ? `${currentHref}/revisions/${citation.sectionRevisionId}` : currentHref,
    isHistorical,
  };
}
