export function sectionReaderHref(lawSlug: string, sectionId: string) { return `/laws/${lawSlug}/sections/${sectionId}`; }

export function isActiveReaderSection(pathname: string, lawSlug: string, sectionId: string) {
  const href = sectionReaderHref(lawSlug, sectionId);
  return pathname === href || pathname.startsWith(`${href}/`);
}
