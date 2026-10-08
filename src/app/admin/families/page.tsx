import Link from "next/link";

import { Container } from "@/components/layout/container";
import { LegalFamilyForm } from "@/components/legal/family-form";
import { requirePagePermission } from "@/modules/auth/access";
import { listFamilyInstruments, listLegalFamilies } from "@/modules/legal/families";

import { createLegalFamilyAction, updateLegalFamilyAction } from "./actions";

export default async function FamiliesPage({
  searchParams,
}: PageProps<"/admin/families">) {
  await requirePagePermission("laws:manage");
  const [families, query] = await Promise.all([listLegalFamilies(), searchParams]);
  const instruments = await Promise.all(families.map(async (family) => [family.id, await listFamilyInstruments(family.id)] as const));
  const byFamily = new Map(instruments);

  return <main className="py-10 sm:py-12"><Container className="max-w-4xl">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl font-semibold">Legal Families</h1><p className="mt-2 text-muted-foreground">Group a principal Act with its related Regulations, Rules, and Directives.</p></div><Link className="rounded bg-primary px-4 py-2 text-primary-foreground" href="/admin/laws/new">Add legal instrument</Link></div>
    {query.message ? <p className="mt-4 rounded-md bg-primary/10 p-3 text-sm text-primary" role="status">{query.message === "family-created" ? "Legal family created." : "Legal family saved."}</p> : null}
    {query.error ? <p className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">{query.error === "duplicate-slug" ? "That URL slug is already in use. Choose a different URL slug." : query.error === "invalid-slug" ? "Enter a title or a valid URL slug using letters, numbers, and hyphens." : "The legal family could not be saved."}</p> : null}
    <section className="mt-6 rounded-xl border bg-card p-5"><LegalFamilyForm action={createLegalFamilyAction} submitLabel="Create legal family" /></section>
    <div className="mt-6 space-y-4">{families.map((family) => <section className="rounded-xl border bg-card p-5" key={family.id}>
      <LegalFamilyForm action={updateLegalFamilyAction} initialValues={family} submitLabel="Save family" />
      <Link className="mt-3 inline-block text-sm text-primary" href={`/admin/laws/new?family=${family.id}`}>Add an instrument to this family</Link>
      <ul className="mt-4 space-y-1 border-t pt-3 text-sm">{byFamily.get(family.id)?.map((instrument) => <li key={instrument.id}><Link className="text-primary hover:underline" href={`/admin/laws/${instrument.id}`}>{instrument.instrumentType} — {instrument.title}</Link></li>) || <li className="text-muted-foreground">No instruments have been added.</li>}</ul>
    </section>)}</div>
  </Container></main>;
}
