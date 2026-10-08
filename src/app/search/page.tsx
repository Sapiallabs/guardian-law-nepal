import Link from "next/link";
import { redirect } from "next/navigation";

import {
  SearchFilterForm,
  type SearchFamilyOption,
  type SearchInstrumentOption,
} from "@/components/legal/search-filter-form";
import { SearchResultSnippet } from "@/components/legal/search-result-snippet";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { requirePagePermission } from "@/modules/auth/access";
import {
  listSearchablePublishedLaws,
  searchPublishedLaw,
} from "@/modules/legal/search";
import {
  MAXIMUM_SEARCH_QUERY_LENGTH,
  parsePublishedLawSearchQuery,
} from "@/modules/legal/search-query";

const uuidPattern = /^[0-9a-f-]{36}$/i;

function getSearchParameter(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim() : "";
}

function getSearchResultHref(lawSlug: string, sectionId: string, query: string) {
  const context = new URLSearchParams({ search: query });
  return `/laws/${lawSlug}/sections/${sectionId}?${context.toString()}`;
}

function getCanonicalSearchHref(query: string, familySlug: string) {
  const parameters = new URLSearchParams();
  if (query) parameters.set("q", query);
  if (familySlug) parameters.set("family", familySlug);
  const search = parameters.toString();
  return search ? `/search?${search}` : "/search";
}

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  await requirePagePermission("law:read-published");
  const query = await searchParams;
  const q = getSearchParameter(query.q);
  const familySlug = getSearchParameter(query.family).toLowerCase();
  const instrumentSlug = getSearchParameter(query.instrument).toLowerCase();
  const legacyLawId = getSearchParameter(query.law);
  const parsedQuery = parsePublishedLawSearchQuery(q);
  const [publishedInstruments, results] = await Promise.all([
    listSearchablePublishedLaws(),
    parsedQuery
      ? searchPublishedLaw(q, {
          familySlug: familySlug || undefined,
          instrumentSlug: instrumentSlug || undefined,
          lawId:
            !familySlug && !instrumentSlug && uuidPattern.test(legacyLawId)
              ? legacyLawId
              : undefined,
        })
      : [],
  ]);

  const instruments: SearchInstrumentOption[] = publishedInstruments.map(
    (instrument) => ({
      familySlug: instrument.familySlug,
      instrumentType: instrument.instrumentType,
      slug: instrument.slug,
      title: instrument.title,
    }),
  );
  const families: SearchFamilyOption[] = [];
  const familySlugs = new Set<string>();
  for (const instrument of publishedInstruments) {
    if (
      instrument.familySlug &&
      instrument.familyTitle &&
      !familySlugs.has(instrument.familySlug)
    ) {
      familySlugs.add(instrument.familySlug);
      families.push({
        slug: instrument.familySlug,
        title: instrument.familyTitle,
      });
    }
  }

  const selectedFamilySlug = families.some(
    (family) => family.slug === familySlug,
  )
    ? familySlug
    : "";
  const requestedInstrument = instruments.find(
    (instrument) => instrument.slug === instrumentSlug,
  );

  // The form never emits this pair, but canonicalize shared/tampered URLs so
  // the selected controls and the server-side filter cannot disagree.
  if (
    selectedFamilySlug &&
    requestedInstrument &&
    requestedInstrument.familySlug !== selectedFamilySlug
  ) {
    redirect(getCanonicalSearchHref(q, selectedFamilySlug));
  }

  const selectedInstrumentSlug = requestedInstrument ? instrumentSlug : "";

  return (
    <main className="py-10 sm:py-12">
      <Container>
        <PageHeader
          description="Search published Acts, provisions, rules, and legal keywords."
          title="Search legal instruments"
        />
        <SearchFilterForm
          families={families}
          instruments={instruments}
          key={`${q}:${selectedFamilySlug}:${selectedInstrumentSlug}`}
          keyword={q}
          selectedFamilySlug={selectedFamilySlug}
          selectedInstrumentSlug={selectedInstrumentSlug}
        />

        {q && !parsedQuery ? (
          <p className="mt-6 text-muted-foreground">
            {q.length > MAXIMUM_SEARCH_QUERY_LENGTH
              ? `Enter a search query of up to ${MAXIMUM_SEARCH_QUERY_LENGTH} characters.`
              : "Enter at least two characters, or a section number such as 1 or 22A."}
          </p>
        ) : null}

        {parsedQuery && !results.length ? (
          <section className="mt-6 rounded-xl border border-dashed bg-muted/30 p-6 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">No matching provisions found.</p>
            <p className="mt-2">Try changing your search terms, selecting a broader Legal Family, or searching all instruments.</p>
          </section>
        ) : null}

        <div className="mt-6 space-y-3">
          {results.map((result) => (
            <Link
              className="block rounded-xl border bg-card p-4 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              href={getSearchResultHref(result.lawSlug, result.sectionId, q)}
              key={result.sectionId}
            >
              <p className="text-sm text-muted-foreground">
                {result.lawTitle} · {result.instrumentType}
              </p>
              <h2 className="mt-1 font-semibold">
                {result.provisionLabel} {result.sectionNumber} — {result.sectionTitle}
              </h2>
              {result.snippet ? (
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  <SearchResultSnippet
                    terms={parsedQuery?.terms ?? []}
                    text={result.snippet}
                  />
                </p>
              ) : null}
            </Link>
          ))}
        </div>
      </Container>
    </main>
  );
}
