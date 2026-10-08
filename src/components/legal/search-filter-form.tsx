"use client";

import { useState } from "react";

import { MAXIMUM_SEARCH_QUERY_LENGTH } from "@/modules/legal/search-query";

export type SearchFamilyOption = {
  slug: string;
  title: string;
};

export type SearchInstrumentOption = {
  familySlug: string | null;
  instrumentType: string;
  slug: string;
  title: string;
};

export function instrumentsForSearchFamily(
  instruments: readonly SearchInstrumentOption[],
  familySlug: string,
) {
  return familySlug
    ? instruments.filter((instrument) => instrument.familySlug === familySlug)
    : [...instruments];
}

type SearchFilterFormProps = {
  families: readonly SearchFamilyOption[];
  instruments: readonly SearchInstrumentOption[];
  keyword: string;
  selectedFamilySlug: string;
  selectedInstrumentSlug: string;
};

export function SearchFilterForm({
  families,
  instruments,
  keyword,
  selectedFamilySlug,
  selectedInstrumentSlug,
}: SearchFilterFormProps) {
  const [familySlug, setFamilySlug] = useState(selectedFamilySlug);
  const [instrumentSlug, setInstrumentSlug] = useState(selectedInstrumentSlug);
  const availableInstruments = instrumentsForSearchFamily(instruments, familySlug);

  function handleFamilyChange(nextFamilySlug: string) {
    setFamilySlug(nextFamilySlug);
    setInstrumentSlug((currentInstrumentSlug) => {
      const currentInstrument = instruments.find(
        (instrument) => instrument.slug === currentInstrumentSlug,
      );

      return !currentInstrument ||
        (nextFamilySlug && currentInstrument.familySlug !== nextFamilySlug)
        ? ""
        : currentInstrumentSlug;
    });
  }

  return (
    <form
      action="/search"
      className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(12rem,0.6fr)_minmax(12rem,0.6fr)_auto] lg:items-end"
      method="get"
    >
      <label className="grid gap-1.5 text-sm font-medium">
        Keyword
        <input
          className="h-10 min-w-0 rounded-md border bg-background px-3"
          defaultValue={keyword}
          maxLength={MAXIMUM_SEARCH_QUERY_LENGTH}
          name="q"
          placeholder="Instrument, provision, or legal text"
          type="search"
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Legal Family
        <select
          className="h-10 rounded-md border bg-background px-3"
          name="family"
          onChange={(event) => handleFamilyChange(event.target.value)}
          value={familySlug}
        >
          <option value="">All Legal Families</option>
          {families.map((family) => (
            <option key={family.slug} value={family.slug}>
              {family.title}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Instrument
        <select
          className="h-10 rounded-md border bg-background px-3"
          name="instrument"
          onChange={(event) => setInstrumentSlug(event.target.value)}
          value={instrumentSlug}
        >
          <option value="">All Instruments</option>
          {availableInstruments.map((instrument) => (
            <option key={instrument.slug} value={instrument.slug}>
              {instrument.title} · {instrument.instrumentType}
            </option>
          ))}
        </select>
      </label>
      <button
        className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        type="submit"
      >
        Search
      </button>
    </form>
  );
}
