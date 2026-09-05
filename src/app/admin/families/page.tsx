import Link from "next/link";

import { Container } from "@/components/layout/container";
import { requirePagePermission } from "@/modules/auth/access";
import { listFamilyInstruments, listLegalFamilies } from "@/modules/legal/families";

import { createLegalFamilyAction, updateLegalFamilyAction } from "./actions";

export default async function FamiliesPage() {
  await requirePagePermission("laws:manage");
  const families = await listLegalFamilies();
  const instruments = await Promise.all(families.map(async (family) => [family.id, await listFamilyInstruments(family.id)] as const));
  const byFamily = new Map(instruments);

  return <main className="py-8"><Container className="max-w-4xl">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl font-semibold">Legal Families</h1><p className="mt-2 text-muted-foreground">Group a principal Act with its related Regulations, Rules, and Directives.</p></div><Link className="rounded bg-primary px-4 py-2 text-primary-foreground" href="/admin/laws/new">Add legal instrument</Link></div>
    <form action={createLegalFamilyAction} className="mt-6 grid gap-3 rounded-xl border bg-card p-5"><input className="border p-2" name="title" placeholder="Companies Act" required /><input className="border p-2" name="slug" placeholder="companies" required /><textarea className="border p-2" name="description" placeholder="Optional description" /><button className="w-fit rounded bg-primary px-3 py-2 text-primary-foreground">Create legal family</button></form>
    <div className="mt-6 space-y-4">{families.map((family) => <section className="rounded-xl border bg-card p-5" key={family.id}>
      <form action={updateLegalFamilyAction} className="grid gap-3"><input name="id" type="hidden" value={family.id} /><label className="grid gap-1 text-sm">Family title<input className="border p-2" defaultValue={family.title} name="title" required /></label><label className="grid gap-1 text-sm">URL slug<input className="border p-2" defaultValue={family.slug} name="slug" required /></label><label className="grid gap-1 text-sm">Description<textarea className="border p-2" defaultValue={family.description || ""} name="description" /></label><div className="flex flex-wrap gap-3"><button className="w-fit text-sm text-primary">Save family</button><Link className="text-sm text-primary" href={`/admin/laws/new?family=${family.id}`}>Add an instrument to this family</Link></div></form>
      <ul className="mt-4 space-y-1 border-t pt-3 text-sm">{byFamily.get(family.id)?.map((instrument) => <li key={instrument.id}><Link className="text-primary hover:underline" href={`/admin/laws/${instrument.id}`}>{instrument.instrumentType} — {instrument.title}</Link></li>) || <li className="text-muted-foreground">No instruments have been added.</li>}</ul>
    </section>)}</div>
  </Container></main>;
}
