import { Container } from "@/components/layout/container";
import { requirePagePermission } from "@/modules/auth/access";
import { listLegalFamilies } from "@/modules/legal/families";

import { createLawAction } from "../actions";

export default async function NewLaw({ searchParams }: PageProps<"/admin/laws/new">) {
  await requirePagePermission("laws:manage");
  const [families, query] = await Promise.all([listLegalFamilies(), searchParams]);
  const selectedFamily = typeof query.family === "string" ? query.family : "";
  return <main className="py-10"><Container className="max-w-2xl"><h1 className="text-3xl font-semibold">Create legal instrument</h1><form action={createLawAction} className="mt-7 grid gap-4 rounded-xl border bg-card p-6">
    <label>Instrument type<select className="mt-1 w-full rounded border p-2" defaultValue="ACT" name="instrumentType"><option value="ACT">Act</option><option value="REGULATION">Regulation</option><option value="RULE">Rule</option><option value="DIRECTIVE">Directive</option></select></label>
    <label>Title<input className="mt-1 w-full rounded border p-2" name="title" required /></label><label>Short title<input className="mt-1 w-full rounded border p-2" name="shortTitle" /></label><label>Year<input className="mt-1 w-full rounded border p-2" name="instrumentYear" /></label>
    <label>Legal family<select className="mt-1 w-full rounded border p-2" defaultValue={selectedFamily} name="legalFamilyId"><option value="">Standalone instrument</option>{families.map((family) => <option key={family.id} value={family.id}>{family.title}</option>)}</select></label><label>Provision label<input className="mt-1 w-full rounded border p-2" defaultValue="Section" name="provisionLabel" required /></label><label>URL slug<input className="mt-1 w-full rounded border p-2" name="slug" placeholder="companies-act" required /></label><button className="rounded bg-primary p-2 text-primary-foreground">Create instrument</button>
  </form></Container></main>;
}
