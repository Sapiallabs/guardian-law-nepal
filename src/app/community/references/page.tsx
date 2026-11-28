import Link from "next/link";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { listPublishedReferenceDocuments } from "@/modules/community/community";

export default async function ReferenceDocumentsPage() {
  const documents = await listPublishedReferenceDocuments();
  return <main className="py-10 sm:py-12"><Container><PageHeader description="Official circulars, notices, directives, guidelines, and other controlled references cited in Guardian Community." eyebrow="Legal references" title="Reference Documents" />{documents.length ? <div className="mt-8 space-y-3">{documents.map((document) => <article className="rounded-xl border bg-card p-5" key={document.id}><p className="text-xs font-semibold text-primary">{document.documentType}</p><h2 className="mt-1 text-lg font-semibold">{document.title}</h2><p className="mt-2 text-sm text-muted-foreground">{document.issuingAuthority}{document.referenceNumber ? ` · ${document.referenceNumber}` : ""}{document.issueDate ? ` · Issued ${document.issueDate.toLocaleDateString()}` : ""}</p>{document.description ? <p className="mt-3 text-sm leading-6">{document.description}</p> : null}{document.officialUrl ? <Link className="mt-4 inline-block text-sm font-medium text-primary hover:underline" href={document.officialUrl} rel="noreferrer" target="_blank">Open official source</Link> : null}</article>)}</div> : <p className="mt-8 rounded-xl border border-dashed p-6 text-muted-foreground">No Reference Documents have been published yet.</p>}</Container></main>;
}
