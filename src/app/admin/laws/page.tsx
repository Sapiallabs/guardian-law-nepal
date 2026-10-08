import Link from "next/link";

import { DeleteInstrumentButton } from "@/components/legal/delete-draft-instrument-button";
import {
  LegalFamilyAccordion,
  LegalFamilyAccordionItem,
} from "@/components/legal/legal-family-accordion";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { requirePagePermission } from "@/modules/auth/access";
import { ROLE_KEYS } from "@/modules/auth/rbac";
import { listLaws } from "@/modules/legal/content";
import { groupLegalFamilyInstruments } from "@/modules/legal/family-grouping";
import { listLegalFamilies } from "@/modules/legal/families";

import { deleteLawAction } from "./actions";

export default async function LawsPage({
  searchParams,
}: PageProps<"/admin/laws">) {
  const principal = await requirePagePermission("laws:manage");
  const isSuperAdmin = principal.roles.includes(ROLE_KEYS.superAdmin);
  const [items, families, query] = await Promise.all([
    listLaws(),
    listLegalFamilies(),
    searchParams,
  ]);
  const familyGroups = groupLegalFamilyInstruments(families, items, {
    includeEmptyFamilies: true,
  });
  const errorMessages: Record<string, string> = {
    "has-private-research-records":
      "This instrument has private research records and cannot be deleted.",
    "has-unsafe-dependencies":
      "This instrument has linked records that must be resolved before it can be deleted.",
    "instrument-not-found": "The selected instrument was not found.",
    "invalid-instrument": "The instrument selection was invalid.",
    "not-authorized": "You are not authorized to delete this instrument.",
    "published-confirmation-required":
      "Type DELETE in the published-instrument confirmation dialog to continue.",
    "published-delete-requires-super-admin":
      "Only a Super Admin may delete a published instrument.",
    "delete-failed": "The instrument could not be deleted.",
  };
  const error =
    typeof query.error === "string"
      ? (errorMessages[query.error] ?? "The instrument could not be deleted.")
      : null;
  const notice =
    query.message === "instrument-deleted"
      ? "Instrument deleted."
      : error;

  return (
    <main className="py-10 sm:py-12">
      <Container>
        <PageHeader
          actions={
            <>
              <Link
                className="rounded-md border px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-muted"
                href="/admin/families"
              >
                Create Legal Family
              </Link>
              <Link
                className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                href="/admin/laws/new"
              >
                Add Instrument
              </Link>
            </>
          }
          description="Create and manage structured Acts and their draft content."
          eyebrow="Content administration"
          title="Start Drafting"
        />

        {notice ? (
          <p
            className={`mt-5 text-sm ${error ? "text-destructive" : "text-primary"}`}
            role="alert"
          >
            {notice}
          </p>
        ) : null}

        {familyGroups.length ? (
          <div className="mt-8">
            <LegalFamilyAccordion defaultOpenValue={familyGroups[0]?.id}>
              {familyGroups.map((group) => (
                <LegalFamilyAccordionItem
                  description={
                    group.family?.description ??
                    (group.isStandalone
                      ? "Instruments not assigned to a Legal Family."
                      : undefined)
                  }
                  instrumentCount={group.instruments.length}
                  key={group.id}
                  title={group.title}
                  value={group.id}
                >
                  {group.instruments.length ? (
                    <>
                      <div className="hidden border-b bg-muted/40 px-5 py-3 text-xs font-medium tracking-wide text-muted-foreground uppercase md:grid md:grid-cols-[minmax(0,1fr)_9rem_7rem_auto] md:items-center md:gap-4">
                        <span>Instrument</span>
                        <span>Type</span>
                        <span>Status</span>
                        <span>Actions</span>
                      </div>
                      <ul className="divide-y">
                        {group.instruments.map((item) => (
                          <li
                            className="grid gap-3 p-5 md:grid-cols-[minmax(0,1fr)_9rem_7rem_auto] md:items-center md:gap-4"
                            key={item.id}
                          >
                            <Link
                              className="min-w-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              href={`/admin/laws/${item.id}`}
                            >
                              <span className="block truncate font-semibold">
                                {item.title}
                              </span>
                              <span className="mt-1 block text-sm text-muted-foreground">
                                Updated {item.updatedAt.toLocaleDateString()}
                              </span>
                            </Link>
                            <p className="text-sm text-muted-foreground">
                              <span className="font-medium md:hidden">Type: </span>
                              {item.instrumentType}
                            </p>
                            <p className="text-sm">
                              <span className="mr-1 font-medium text-muted-foreground md:hidden">
                                Status:
                              </span>
                              <span className="inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                                {item.hasPublishedHistory ? "Published" : "Draft"}
                              </span>
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
                              <Link
                                className="rounded px-2 py-1 text-sm font-medium text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                href={`/admin/laws/${item.id}`}
                              >
                                Edit
                              </Link>
                              {!item.hasPublishedHistory || isSuperAdmin ? (
                                <DeleteInstrumentButton
                                  action={deleteLawAction}
                                  lawId={item.id}
                                  published={item.hasPublishedHistory}
                                  title={item.title}
                                />
                              ) : null}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="p-5 text-sm text-muted-foreground">
                      No instruments in this Legal Family yet.
                    </p>
                  )}
                </LegalFamilyAccordionItem>
              ))}
            </LegalFamilyAccordion>
          </div>
        ) : (
          <p className="mt-8 rounded-xl border bg-card p-8 text-muted-foreground">
            No instruments yet. Add the first legal instrument to begin manual entry.
          </p>
        )}
      </Container>
    </main>
  );
}
