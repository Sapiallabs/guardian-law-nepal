import Link from "next/link";

import { Container } from "@/components/layout/container";
import { requirePagePermission } from "@/modules/auth/access";
import { getPublishedLaws } from "@/modules/legal/reader";

export default async function LawsPage() {
  await requirePagePermission("law:read-published");
  const instruments = await getPublishedLaws();
  return <main className="py-10"><Container><h1 className="text-3xl font-semibold">Legal Library</h1><p className="mt-2 text-muted-foreground">Published Acts, Regulations, Rules, and Directives available for research.</p>{instruments.length ? <div className="mt-8 grid gap-4 sm:grid-cols-2">{instruments.map((instrument) => <Link className="rounded-xl border bg-card p-5 hover:border-primary" href={`/laws/${instrument.slug}`} key={instrument.id}><p className="text-xs font-semibold text-primary">{instrument.instrumentType}</p><h2 className="mt-1 font-semibold">{instrument.title}</h2>{instrument.shortTitle ? <p className="mt-1 text-sm text-muted-foreground">{instrument.shortTitle}</p> : null}</Link>)}</div> : <p className="mt-8 text-muted-foreground">No published legal instruments are available yet.</p>}</Container></main>;
}
