import Link from "next/link";
import { notFound } from "next/navigation";

import { Container } from "@/components/layout/container";
import { LawContentsNav } from "@/components/legal/law-contents-nav";
import {
  getPublishedLawBySlug,
  listPublishedFamilyInstruments,
} from "@/modules/legal/reader";

export default async function LawLayout({
  children,
  params,
}: LayoutProps<"/laws/[lawSlug]">) {
  const { lawSlug } = await params;
  const data = await getPublishedLawBySlug(lawSlug);
  if (!data) notFound();

  const familyInstruments = data.law.legalFamilyId
    ? await listPublishedFamilyInstruments(data.law.legalFamilyId)
    : [];

  return (
    <main className="py-8">
      <Container className="max-w-[120rem] px-6 xl:px-8">
        <Link className="text-sm text-primary" href="/laws">← Legal Library</Link>
        <h1 className="mt-2 text-3xl font-semibold">{data.law.title}</h1>
        <nav aria-label="Instrument navigation" className="mt-4 flex flex-wrap gap-2">
          <Link
            className="rounded-md border px-3 py-1.5 text-sm text-primary hover:bg-muted"
            href={`/laws/${lawSlug}`}
          >
            Reader
          </Link>
          {familyInstruments
            .filter((instrument) => instrument.id !== data.law.id)
            .map((instrument) => (
              <Link
                className="rounded-md border px-3 py-1.5 text-sm text-primary hover:bg-muted"
                href={`/laws/${instrument.slug}`}
                key={instrument.id}
              >
                {instrument.title}
              </Link>
            ))}
        </nav>
        <div className="law-reader-layout mt-8" data-law-reader-layout>
          <LawContentsNav
            chapters={data.chapters}
            lawSlug={lawSlug}
            provisionLabel={data.law.provisionLabel}
          />
          <section className="law-reader-main min-w-0">{children}</section>
        </div>
      </Container>
    </main>
  );
}
