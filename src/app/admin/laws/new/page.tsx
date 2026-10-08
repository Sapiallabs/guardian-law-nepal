import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { LegalInstrumentForm } from "@/components/legal/instrument-form";
import { requirePagePermission } from "@/modules/auth/access";
import { listLegalFamilies } from "@/modules/legal/families";

import { createLawAction } from "../actions";

export default async function NewLaw({ searchParams }: PageProps<"/admin/laws/new">) {
  await requirePagePermission("laws:manage");
  const [families, query] = await Promise.all([listLegalFamilies(), searchParams]);
  const selectedFamily = typeof query.family === "string" ? query.family : "";
  const errorMessage = query.error === "duplicate-slug"
    ? "That URL slug is already in use. Choose a different URL slug."
    : query.error === "invalid-slug"
      ? "Enter an instrument title or a valid URL slug using letters, numbers, and hyphens."
      : query.error
        ? "The legal instrument could not be created."
        : null;
  return (
    <main className="py-10 sm:py-12">
      <Container>
        <PageHeader
          description="Set up the title, type, and initial details for a new legal instrument."
          title="Create legal instrument"
        />
        <div className="max-w-2xl">
          {errorMessage ? (
            <p className="mt-6 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
              {errorMessage}
            </p>
          ) : null}
          <section className="mt-8 rounded-xl border bg-card p-6">
            <LegalInstrumentForm
              action={createLawAction}
              families={families}
              selectedFamilyId={selectedFamily}
              submitLabel="Create instrument"
            />
          </section>
        </div>
      </Container>
    </main>
  );
}
