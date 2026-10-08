import Link from "next/link";

import {
  LegalFamilyAccordion,
  LegalFamilyAccordionItem,
} from "@/components/legal/legal-family-accordion";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { requirePagePermission } from "@/modules/auth/access";
import { groupLegalFamilyInstruments } from "@/modules/legal/family-grouping";
import { listLegalFamilies } from "@/modules/legal/families";
import { getPublishedLaws } from "@/modules/legal/reader";

export default async function LawsPage() {
  await requirePagePermission("law:read-published");
  const [families, instruments] = await Promise.all([
    listLegalFamilies(),
    getPublishedLaws(),
  ]);
  const familyGroups = groupLegalFamilyInstruments(families, instruments);

  return (
    <main className="py-10 sm:py-12">
      <Container>
        <PageHeader
          description="Published Acts, Regulations, Rules, and Directives available for research."
          title="Legal Library"
        />
        {instruments.length ? (
          <div className="mt-8">
            <LegalFamilyAccordion defaultOpenValue={familyGroups[0]?.id}>
              {familyGroups.map((group) => (
                <LegalFamilyAccordionItem
                  description={
                    group.family?.description ??
                    (group.isStandalone
                      ? "Published instruments not assigned to a Legal Family."
                      : undefined)
                  }
                  instrumentCount={group.instruments.length}
                  key={group.id}
                  title={group.title}
                  value={group.id}
                >
                  <ul className="divide-y">
                    {group.instruments.map((instrument) => (
                      <li key={instrument.id}>
                        <Link
                          className="block px-5 py-4 transition-colors hover:bg-muted focus-visible:relative focus-visible:z-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          href={`/laws/${instrument.slug}`}
                        >
                          <p className="text-xs font-semibold text-primary">
                            {instrument.instrumentType}
                          </p>
                          <span className="mt-1 block font-semibold">
                            {instrument.title}
                          </span>
                          {instrument.shortTitle ? (
                            <span className="mt-1 block text-sm text-muted-foreground">
                              {instrument.shortTitle}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </LegalFamilyAccordionItem>
              ))}
            </LegalFamilyAccordion>
          </div>
        ) : (
          <p className="mt-8 text-muted-foreground">No published legal instruments are available yet.</p>
        )}
      </Container>
    </main>
  );
}
